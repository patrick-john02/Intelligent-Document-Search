"""Re-embed stored chunks with the configured embedding provider (EMBEDDING_PROVIDER).

Why: nomic vectors (768) and Qwen3 vectors (1024) can't be compared, so after switching
provider every stored chunk must be re-embedded, or removed.

Usage (run from the project root):
  python -m scripts.reembed_vectors --list
  python -m scripts.reembed_vectors --version-ids 3,5,8               (dry run: shows what would happen)
  python -m scripts.reembed_vectors --version-ids 3,5,8 --apply --delete-unselected
"""
import argparse
import asyncio
import sys

from sqlalchemy import text

from core.configurations import app_settings, embedding_model
from core.database import SessionLocal

LIST_SQL = text("""
    SELECT e.cmetadata->>'document_version_id' AS version_id,
           COUNT(*) AS chunks,
           COALESCE(SUM(LENGTH(e.document)), 0) AS chars,
           MIN(vector_dims(e.embedding)) AS dims,
           MAX(d.title) AS title,
           MAX(d.clearance_level::text) AS clearance
    FROM langchain_pg_embedding e
    LEFT JOIN document_version dv ON dv.id::text = e.cmetadata->>'document_version_id'
    LEFT JOIN documents d ON d.id = dv.document_id
    GROUP BY 1
    ORDER BY 1
""")

CHUNKS_SQL = text("""
    SELECT id, document FROM langchain_pg_embedding
    WHERE cmetadata->>'document_version_id' = :vid
    ORDER BY id
""")

UPDATE_SQL = text("UPDATE langchain_pg_embedding SET embedding = CAST(:vec AS vector) WHERE id = :id")

DELETE_UNSELECTED_SQL = text("""
    DELETE FROM langchain_pg_embedding
    WHERE cmetadata->>'document_version_id' IS NULL
       OR NOT (cmetadata->>'document_version_id' = ANY(:keep))
""")

DIMS_SQL = text("SELECT vector_dims(embedding) AS dims, COUNT(*) FROM langchain_pg_embedding GROUP BY 1")


def _to_pgvector(vector: list[float]) -> str:
    # pgvector accepts the text form '[0.1,0.2,...]'
    return "[" + ",".join(str(float(x)) for x in vector) + "]"


async def list_versions() -> list:
    async with SessionLocal() as session:
        rows = (await session.execute(LIST_SQL)).all()
    print(f"\nProvider now: {app_settings.EMBEDDING_PROVIDER} ({type(embedding_model).__name__})\n")
    print(f"{'version':>8}  {'chunks':>6}  {'~tokens':>8}  {'dims':>5}  {'clearance':<13} title")
    for r in rows:
        print(f"{str(r.version_id):>8}  {r.chunks:>6}  {r.chars // 4:>8}  {r.dims:>5}  "
              f"{str(r.clearance):<13} {r.title or '(unknown)'}")
    return rows


async def reembed_version(vid: str) -> int:
    async with SessionLocal() as session:
        rows = (await session.execute(CHUNKS_SQL, {"vid": vid})).all()
        if not rows:
            print(f"  version {vid}: no chunks found, skipped")
            return 0

        vectors = await embedding_model.aembed_documents([r.document for r in rows])
        if len(vectors) != len(rows):
            raise RuntimeError(f"version {vid}: got {len(vectors)} vectors for {len(rows)} chunks")

        await session.execute(UPDATE_SQL, [
            {"id": r.id, "vec": _to_pgvector(v)} for r, v in zip(rows, vectors)
        ])
        await session.commit()          # one commit per version: a failure later keeps earlier work
        print(f"  version {vid}: {len(rows)} chunks re-embedded ({len(vectors[0])} dims)")
        return len(rows)


async def main() -> None:
    parser = argparse.ArgumentParser(description="Re-embed stored chunks with the configured provider.")
    parser.add_argument("--list", action="store_true", help="only list stored versions")
    parser.add_argument("--version-ids", default="", help="comma-separated document_version ids to re-embed")
    parser.add_argument("--apply", action="store_true", help="really write changes (default: dry run)")
    parser.add_argument("--delete-unselected", action="store_true",
                        help="delete vectors of versions NOT chosen (needed so no old-size vectors remain)")
    args = parser.parse_args()

    rows = await list_versions()
    if args.list:
        return

    selected = [v.strip() for v in args.version_ids.split(",") if v.strip()]
    if not selected:
        print("\nChoose versions with --version-ids 3,5,8 (only documents allowed to go to Cloudflare).")
        return

    known = {str(r.version_id) for r in rows}
    unknown = [v for v in selected if v not in known]
    if unknown:
        print(f"\nUnknown version ids: {unknown}")
        return

    chosen = [r for r in rows if str(r.version_id) in selected]
    others = [r for r in rows if str(r.version_id) not in selected]
    print(f"\nWill re-embed {len(chosen)} version(s), {sum(r.chunks for r in chosen)} chunks, "
          f"~{sum(r.chars for r in chosen) // 4} tokens.")
    if others:
        action = "DELETE their vectors" if args.delete_unselected else "leave them (search will break: mixed sizes)"
        print(f"Not chosen: {len(others)} version(s) -> {action}.")

    if not args.apply:
        print("\nDry run only. Add --apply to write changes.")
        return

    for vid in selected:
        await reembed_version(vid)

    async with SessionLocal() as session:
        if args.delete_unselected and others:
            result = await session.execute(DELETE_UNSELECTED_SQL, {"keep": selected})
            await session.commit()
            print(f"  deleted {result.rowcount} vectors of unselected versions")
        dims = (await session.execute(DIMS_SQL)).all()

    print("\nVector sizes now:", {d.dims: d.count for d in dims})
    if len(dims) > 1:
        print("⚠ Mixed vector sizes remain. Search will fail. Re-run with --delete-unselected or re-embed the rest.")
    else:
        print("✅ All vectors have the same size.")


if __name__ == "__main__":
    # Windows consoles default to cp1252, which crashes on titles with special characters
    # (e.g. a non-breaking hyphen) and on the ⚠/✅ symbols. Print UTF-8, replacing anything unprintable.
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    asyncio.run(main())
