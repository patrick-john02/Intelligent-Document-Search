"""Inventory changed chunks, or queue checkpoint re-indexing for explicitly selected IDs.

Run from the repository root with `python -m scripts.reindex_changed_chunks`.
The default and `--list` both perform the read-only inventory.
"""

import argparse
import asyncio
from contextlib import redirect_stderr, redirect_stdout
from dataclasses import dataclass
import logging
import os
import sys

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession


READ_ONLY = text("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY")
VECTOR_SIZES = text("""
    SELECT vector_dims(embedding), count(*)
    FROM langchain_pg_embedding
    WHERE embedding IS NOT NULL
    GROUP BY 1 ORDER BY 1
""")
VERSIONS = text("""
    WITH indexed_vectors AS (
        SELECT DISTINCT cmetadata->>'document_version_id' AS version_id
        FROM langchain_pg_embedding
        WHERE embedding IS NOT NULL
    )
    SELECT v.id, v.document_id, v.version_number, d.clearance_level::text AS clearance,
           CASE
               WHEN v.status IS DISTINCT FROM 'indexed' THEN 'not indexed'
               WHEN v.is_current IS NOT TRUE THEN 'not current'
               WHEN d.is_deleted IS NOT FALSE THEN 'document deleted'
               WHEN e.full_text IS NULL OR e.full_text !~ '[^[:space:]]' THEN 'no saved text'
               WHEN vectors.version_id IS NULL THEN 'no stored vectors'
           END AS skip_reason
    FROM document_version v
    JOIN documents d ON d.id = v.document_id
    LEFT JOIN document_extractions e ON e.document_version_id = v.id
    LEFT JOIN indexed_vectors vectors ON vectors.version_id = v.id::text
    ORDER BY v.id
""")
SAVED_TEXT = text("""
    SELECT full_text FROM document_extractions WHERE document_version_id = :version_id
""")
STORED_CHUNKS = text("""
    SELECT chunk_index, content FROM document_chunks
    WHERE document_version_id = :version_id ORDER BY chunk_index
""")


@dataclass(frozen=True)
class Comparison:
    version_id: int
    clearance: str
    old_count: int
    new_count: int
    changed_count: int
    has_table: bool


def compare_chunks(version_id: int, clearance: str, old_chunks: list[tuple[int, str]],
                   saved_text: str, document_id: int, version_number: int) -> Comparison:
    """Compare indexed child content in chunk-index order, counting additions/removals."""
    from rag.chunker import chunk_document
    from rag.metadata import DocumentMetadata

    # Titles and file names do not participate in chunk content generation.
    metadata = DocumentMetadata(document_id, version_id, version_number, clearance, file_name="")
    result = chunk_document(saved_text, metadata)
    old_by_index = dict(old_chunks)
    new_by_index = {chunk.chunk_index: chunk.content for chunk in result.chunks}
    changed = sum(old_by_index.get(index) != new_by_index.get(index)
                  for index in old_by_index.keys() | new_by_index.keys())
    return Comparison(
        version_id, clearance, len(old_chunks), len(new_by_index), changed,
        any(parent.chunk_type == "table" for parent in result.parents),
    )


async def inspect_versions(session: AsyncSession, selected: list[int] | None,
                           *, compare: bool = True
                           ) -> tuple[dict[int, int], dict[int, str | None], list[Comparison]]:
    """Read eligibility and chunk contents from one consistent snapshot."""
    async with asyncio.timeout(10):
        await session.execute(READ_ONLY)
    sizes = dict((size, count) for size, count in (await session.execute(VECTOR_SIZES)).tuples())
    versions = (await session.execute(VERSIONS)).all()
    eligibility = {row.id: row.skip_reason for row in versions}
    comparisons = []
    for row in versions:
        if not compare or row.skip_reason is not None or (selected is not None and row.id not in selected):
            continue
        params = {"version_id": row.id}
        saved_text = (await session.execute(SAVED_TEXT, params)).scalar_one()
        old_chunks = [(index, content) for index, content in (await session.execute(STORED_CHUNKS, params))]
        comparisons.append(compare_chunks(row.id, row.clearance, old_chunks, saved_text,
                                          row.document_id, row.version_number))
    return sizes, eligibility, comparisons


def apply_guard(selected: list[int] | None, provider: str, allow_cloudflare: bool) -> str | None:
    if not selected:
        return "Apply requires explicit --version-ids."
    if provider == "cloudflare" and not allow_cloudflare:
        return "Cloudflare sends document text off-machine. Apply requires --allow-cloudflare-text-transfer."
    return None


def rejected_versions(selected: list[int], eligibility: dict[int, str | None]) -> dict[int, str]:
    rejected = {}
    for version_id in selected:
        reason = eligibility.get(version_id, "unknown version")
        if reason is not None:
            rejected[version_id] = reason
    return rejected


def parse_version_ids(value: str) -> list[int]:
    ids = [part.strip() for part in value.split(",")]
    if any(not part.isascii() or not part.isdecimal() or len(part) > 10 for part in ids):
        raise argparse.ArgumentTypeError("Expected comma-separated positive integer version IDs.")
    numbers = list(dict.fromkeys(map(int, ids)))
    if any(number < 1 or number > 2_147_483_647 for number in numbers):
        raise argparse.ArgumentTypeError("Version IDs are outside the supported range.")
    return numbers


def report_inventory(sizes: dict[int, int], eligibility: dict[int, str | None],
                     comparisons: list[Comparison], selected: list[int] | None) -> None:
    print(f"Stored vector dimensions and counts: {sizes}")
    for version_id, reason in eligibility.items():
        if reason is not None and (selected is None or version_id in selected):
            print(f"Skipped version {version_id}: {reason}")
    for version_id in rejected_versions(selected or [], eligibility):
        if version_id not in eligibility:
            print(f"Skipped version {version_id}: unknown version")
    changed = [row for row in comparisons if row.changed_count]
    for row in changed:
        print(f"Version {row.version_id}: clearance={row.clearance} old={row.old_count} "
              f"new={row.new_count} changed={row.changed_count} table={'yes' if row.has_table else 'no'}")
    print(f"Compared: {len(comparisons)}; affected: {len(changed)}; "
          f"affected with tables: {sum(row.has_table for row in changed)}")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    modes = parser.add_mutually_exclusive_group()
    modes.add_argument("--list", action="store_true", help="list changed versions (same as the default)")
    modes.add_argument("--apply", action="store_true", help="queue checkpoint re-indexing for selected versions")
    parser.add_argument("--version-ids", type=parse_version_ids, help="comma-separated document version IDs")
    parser.add_argument("--allow-cloudflare-text-transfer", action="store_true",
                        help="explicitly permit the worker to send selected document text to Cloudflare")
    args, extra = parser.parse_known_args()
    if extra:
        parser.error("Unrecognized arguments.")

    stage = "load application configuration"
    queued = []
    previous_logging = logging.root.manager.disable
    try:
        # Library logs and exception details may include database or document data.
        logging.disable(logging.CRITICAL)
        with open(os.devnull, "w") as sink, redirect_stdout(sink), redirect_stderr(sink):
            from core.configurations import app_settings
            from core.database import SessionLocal

            refusal = apply_guard(args.version_ids, app_settings.EMBEDDING_PROVIDER.strip().lower(),
                                  args.allow_cloudflare_text_transfer) if args.apply else None
            if not refusal:
                stage = "inspect PostgreSQL in a read-only transaction"

                async def inspect() -> tuple[dict[int, int], dict[int, str | None], list[Comparison]]:
                    async with SessionLocal() as session:
                        return await inspect_versions(session, args.version_ids, compare=not args.apply)

                sizes, eligibility, comparisons = asyncio.run(inspect())
                if args.apply:
                    rejected = rejected_versions(args.version_ids, eligibility)
                    if not rejected:
                        stage = "queue checkpoint re-indexing"
                        from rag.pipeline import reindex_from_checkpoint

                        for version_id in args.version_ids:
                            stage = f"queue checkpoint re-indexing for version {version_id}"
                            reindex_from_checkpoint(version_id)
                            queued.append(version_id)
    except Exception as exc:
        if queued:
            print(f"Queued version IDs: {queued}")
        print(f"Could not {stage} ({type(exc).__name__}).", file=sys.stderr)
        return 1
    finally:
        logging.disable(previous_logging)

    if refusal:
        print(refusal, file=sys.stderr)
        return 2
    if args.apply:
        if rejected:
            for version_id, reason in rejected.items():
                print(f"Refused version {version_id}: {reason}", file=sys.stderr)
            return 2
        print(f"Queued version IDs: {queued}")
    else:
        report_inventory(sizes, eligibility, comparisons, args.version_ids)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
