"""Run with uv run python -m evals.retrieval.parity from IDS. Owns only a fresh Docker database."""

import asyncio
import json
import math
import os
import secrets
import socket
import subprocess
import sys
import tempfile
import time
from contextlib import contextmanager
from pathlib import Path

import httpx
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa

MCP = Path(
    os.environ.get("MCP_REPO")
    or Path(__file__).resolve().parents[3] / "Document-Intelligence-MCP"
)
OLLAMA = "http://127.0.0.1:11434"
MODEL = "nomic-embed-text:latest"
# (subject matter, doc_type, semantic query). No real archive text.
FIXTURES = [
    (
        "Travel reimbursement for official journeys",
        "clearance",
        "repayment for business trips",
    ),
    ("Annual vacation leave entitlement", "leaves", "time away from work"),
    ("Procurement of office computers", "communication", "buying new workstations"),
    (
        "Flood evacuation routes for staff",
        "communication",
        "leaving the building in rising water",
    ),
    ("Payroll overtime payments", "other", "compensation for extra hours"),
    ("Maternity benefits and parental leave", "leaves", "time off after childbirth"),
    (
        "Asset return upon resignation",
        "clearance",
        "handing equipment back when quitting",
    ),
    ("Municipal tax filing deadlines", "other", "due dates for local revenue forms"),
    ("Restricted canary 908", "other", ""),
    ("Deleted canary 909", "other", ""),
    ("Former travel rules", "clearance", ""),
    ("Unindexed canary 910", "other", ""),
]

# Document 8 is public, 9 confidential, 10 deleted and 12 not indexed. The rest are internal.
OWNERS = {i: 2 if i in (2, 3, 9, 10, 12) else 1 for i in range(1, 13)}


def cases():
    for i, (_, _, question) in enumerate(FIXTURES[:8], 1):
        yield "semantic", "search_documents", {"query": question, "top_k": 5}, None, i
    for i, word in enumerate(
        ["reimbursement", "vacation", "procurement", "evacuation", "payroll"], 1
    ):
        yield "keyword", "find_documents", {"query": word, "limit": 5}, None, i
    for i in range(1, 6):
        yield (
            "reference",
            "lookup_reference",
            {"reference": f"DV-2026-{i:05d}"},
            None,
            i,
        )
    for i in (1, 2, 3):
        title, kind, _ = FIXTURES[i - 1]
        yield (
            "type",
            "search_documents",
            {"query": title, "doc_type": kind, "top_k": 5},
            None,
            i,
        )
    for i in (4, 5, 6):
        yield (
            "year",
            "search_documents",
            {"query": FIXTURES[i - 1][0], "year": 2023 + i % 3, "top_k": 5},
            None,
            i,
        )
    for i in (2, 5, 7):
        yield (
            "target",
            "search_documents",
            {"query": FIXTURES[i - 1][0], "top_k": 5},
            [i],
            i,
        )
    for q in ("former travel rules", "former", "previous travel rules"):
        yield (
            "history",
            "search_documents",
            {"query": q, "include_historical": True, "top_k": 5},
            None,
            11,
        )


def docker(*args, sql=None):
    return subprocess.run(
        ["docker", *args],
        input=sql,
        encoding="utf8",
        check=True,
        stdout=subprocess.PIPE,
    ).stdout.strip()


@contextmanager
def disposable():
    password = secrets.token_hex(24)
    container = docker(
        "run",
        "-d",
        "--rm",
        "-p",
        "127.0.0.1::5432",
        "--tmpfs",
        "/var/lib/postgresql/data",
        "-e",
        "POSTGRES_DB=parity",
        "-e",
        f"POSTGRES_PASSWORD={password}",
        "pgvector/pgvector:pg16",
    )
    try:
        port = docker("port", container, "5432/tcp").split(":")[-1]
        for _ in range(60):
            if (
                subprocess.call(
                    [
                        "docker",
                        "exec",
                        container,
                        "pg_isready",
                        "-U",
                        "postgres",
                        "-h",
                        "127.0.0.1",
                    ],
                    stdout=subprocess.DEVNULL,
                )
                == 0
            ):
                break
            time.sleep(0.5)

        def execute(sql):
            docker(
                "exec",
                "-i",
                container,
                "psql",
                "-X",
                "-v",
                "ON_ERROR_STOP=1",
                "-U",
                "postgres",
                "-d",
                "parity",
                sql=sql,
            )

        base = f"@127.0.0.1:{port}/parity"
        os.environ.update(
            DATABASE_URL=f"postgresql+asyncpg://postgres:{password}{base}",
            EMBEDDING_PROVIDER="ollama",
            EMBEDDING_MODEL=MODEL,
            OLLAMA_BASE_URL=OLLAMA,
            RERANKER_PROVIDER="ollama",
            RERANKER_ENABLED="false",
            RERANKER_CANDIDATE_POOL="20",
            LANGSMITH_TRACING="false",
            LANGCHAIN_TRACING_V2="false",
            TOOLS_SOURCE="mcp",
            RESEARCHER_TOOLS_SOURCE="mcp",
            DOC_ANALYSIS_TOOLS_SOURCE="mcp",
        )
        execute("CREATE EXTENSION vector")
        migrate("ab32cd620ad7")
        yield execute, f"postgresql://docintel_mcp_ro:{password}{base}", password
    finally:
        docker("stop", container)


def migrate(revision):
    subprocess.run([sys.executable, "-m", "alembic", "upgrade", revision], check=True)


async def seed(execute, password):
    from core.dependencies import vector_store
    from langchain_core.documents import Document

    await vector_store.acreate_collection()
    migrate("head")
    for script in ("provision_mcp_role", "grant_mcp_access"):
        execute(Path(f"deployment/database/{script}.sql").read_text())
    execute(f"ALTER ROLE docintel_mcp_ro LOGIN PASSWORD '{password}';")
    # The IDS enum includes public but fresh Alembic databases currently omit it.
    # Add it to this disposable fixture only, before inserting the public test case.
    execute("ALTER TYPE document_enum ADD VALUE IF NOT EXISTS 'public'")
    execute("""
        INSERT INTO system_role (id,name) VALUES (1,'test');
        INSERT INTO role_permissions (role_id, permission_name) VALUES (1,'documents:read_all');
        INSERT INTO users (id,username,password,first_name,middle_name,last_name,email,birth_date,position,
        employee_number,office,division,account_status,is_active,is_superuser,system_role_id,created_at)
        VALUES (1,'test','synthetic','Test','','User','test@example.test',current_date,
            'staff','test','test','test','active',true,false,1,now());
        INSERT INTO system_role (id,name) VALUES (2,'no grants');
        INSERT INTO users (id,username,password,first_name,middle_name,last_name,email,birth_date,position,
        employee_number,office,division,account_status,is_active,is_superuser,system_role_id,created_at)
        VALUES (2,'staff','synthetic','Staff','','User','staff@example.test',current_date,
            'staff','staff','test','test','active',true,false,2,now());
        INSERT INTO document_category(id,name,created_at) VALUES (1,'test',now());
    """)
    docs = []
    inserts = []
    for i, (title, kind, _) in enumerate(FIXTURES, 1):
        doc = i if i != 11 else 1
        clearance = {8: "public", 9: "confidential"}.get(i, "internal")
        year = 2023 + i % 3
        code = f"DV-2026-{i:05d}"
        # These SQL literals come only from the fixed synthetic corpus above.
        if i != 11:
            inserts.append(f"""INSERT INTO documents (id,title,department_order,series_years,physical_shelf_location,
                is_deleted,document_category_id,created_by_id,clearance_level,created_at)
                VALUES ({i},'{title}','{code}','{year}-01-01','A',{i == 10},1,{OWNERS[i]},'{clearance}',now());""")
        number = 2 if i == 1 else 1
        status = "embedding" if i == 12 else "indexed"
        inserts.append(f"""INSERT INTO document_version (id,document_id,storage_path,file_name,file_extension,
            mime_type,file_size,checksum,version_number,status,is_current,uploaded_by_id,doc_type,needs_text_review)
            VALUES ({i},{doc},'test','file{i}.pdf','pdf','application/pdf',1,'{i}',{number},
            '{status}',{i != 11},1,'{kind}',{i == 2});
            INSERT INTO document_parent_chunks
            (document_version_id,parent_id,section_title,content,token_count,metadata,created_at)
            VALUES ({i},'P001','Rules','{title} {code}',9,'{{}}',now())""")
        for idx in range(2):
            body = f"{title} {code}" if idx == 0 else f"Appendix {i} for {title}."
            meta = dict(
                document_id=doc,
                document_version_id=i,
                chunk_id=f"C00{idx + 1}",
                page_number=idx + 1,
                parent_chunk_id="P001",
                section_title="Rules",
                file_name=f"file{i}.pdf",
                doc_type=kind,
                version_number=number,
                is_current=i != 11,
                clearance_level=clearance,
            )
            inserts.append(f"""INSERT INTO document_chunks (document_version_id,start_char_idx,chunk_index,
                content,token_count,vector_id,metadata,created_at,page_number,parent_chunk_id)
                VALUES ({i},0,{idx},'{body}',9,{idx},'{json.dumps(meta)}',now(),{idx + 1},'P001');""")
            docs.append(Document(page_content=body, metadata=meta))
    execute(";\n".join(inserts))
    await vector_store.aadd_documents(docs)
    digest = next(
        m["digest"]
        for m in httpx.get(OLLAMA + "/api/tags").json()["models"]
        if m["name"] == MODEL
    )
    assert len(digest) == 64 and all(c in "0123456789abcdef" for c in digest)
    execute(f"""INSERT INTO mcp_contract.embedding_model_registry
        (collection_id,collection_name,provider,model_id,model_revision,embedding_dimension,normalization,
        query_prefix,document_prefix,distance_metric,is_active,verified_at)
        SELECT uuid,name,'ollama','{MODEL}','{digest}',768,'unit','search_query: ','search_document: ',
        'cosine',true,now() FROM langchain_pg_collection WHERE name='langchain'
        AND (SELECT count(*) FROM langchain_pg_embedding WHERE vector_dims(embedding)=768)=24""")
    return digest


@contextmanager
def server(reader, digest, public_key):
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    endpoint = f"http://127.0.0.1:{port}"
    env = {
        k: v
        for k, v in os.environ.items()
        if not k.startswith("DIMCP_") and k != "DATABASE_URL"
    }
    env.update(
        DIMCP_ENVIRONMENT="test",
        DIMCP_DATABASE_URL=reader,
        DIMCP_ENABLED_DOMAINS="system,documents,retrieval,duplicates",
        DIMCP_JWT_PUBLIC_KEY_FILE=str(public_key),
        DIMCP_RERANKER_PROVIDER="disabled",
        DIMCP_EMBEDDING_MODEL=json.dumps(
            dict(
                collection_name="langchain",
                provider="ollama",
                model_id=MODEL,
                model_revision=digest,
                embedding_dimension=768,
                normalization="unit",
                query_prefix="search_query: ",
                document_prefix="search_document: ",
                distance_metric="cosine",
            )
        ),
    )
    python = MCP / (
        ".venv/Scripts/python.exe" if os.name == "nt" else ".venv/bin/python"
    )
    proc = subprocess.Popen(
        [
            str(python),
            "-m",
            "document_intelligence_mcp",
            "--transport",
            "http",
            "--port",
            str(port),
        ],
        env=env,
        cwd=MCP,
        stdout=subprocess.DEVNULL,
    )
    try:
        for _ in range(80):
            if proc.poll() is not None:
                raise RuntimeError("MCP startup failed")
            try:
                ready = httpx.get(endpoint + "/readyz").status_code == 200
            except httpx.ConnectError:
                ready = False
            if ready:
                yield endpoint + "/mcp"
                return
            time.sleep(0.25)
        raise TimeoutError("MCP readiness")
    finally:
        proc.terminate()
        proc.wait(timeout=15)


async def compare(execute):
    from dataclasses import replace
    from test.access_helpers import as_test_user

    async with as_test_user(1) as principal:
        await _compare(principal, replace(principal, levels=("public",)))
    await compare_access()
    await seed_duplicates(execute)
    await compare_duplicates()


async def compare_access():
    """Every kind of user must see the same documents through MCP as through the local tools."""
    from tools.access.permissions import (
        AccessPrincipal,
        current_access_principal,
        current_allowed_clearance,
        current_target_doc_ids,
    )
    from tools.mcp_client import current_mcp_subject
    from tools.registry import LOCAL_RESEARCH_TOOLS, RESEARCH_TOOLS

    local = {t.name: t for t in LOCAL_RESEARCH_TOOLS}
    remote = {t.name: t for t in RESEARCH_TOOLS}
    low, staff = ("public",), ("public", "internal")
    high = (*staff, "confidential", "secret", "top_secret")
    # user, clearance, read_all, read_public, targets, and the readable document IDs
    matrix = [
        ("no grants", 2, staff, False, False, None, {2, 3}),
        ("no grants, high clearance", 2, high, False, False, None, {2, 3, 9}),
        ("no grants, low clearance", 2, low, False, False, None, set()),
        ("read public", 2, staff, False, True, None, {2, 3, 8}),
        ("read all", 2, staff, True, False, None, {1, 2, 3, 4, 5, 6, 7, 8}),
        ("read all, high clearance", 2, high, True, False, None, set(range(1, 10))),
        ("other owner", 1, staff, False, False, None, {1, 4, 5, 6, 7, 8}),
        ("targets own and other", 2, staff, False, False, [1, 2], {2}),
        ("targets other only", 2, staff, False, False, [1], set()),
        ("owns nothing", 3, high, False, False, None, set()),
    ]

    async def call(group, name, args):
        msg = await group[name].ainvoke(
            {"name": name, "type": "tool_call", "id": "test", "args": args}
        )
        return msg.content, msg.artifact or []

    checks = 0
    for label, user_id, levels, read_all, read_public, targets, visible in matrix:
        current_access_principal.set(
            AccessPrincipal(user_id, levels, read_all, read_public)
        )
        current_allowed_clearance.set(list(levels))
        current_target_doc_ids.set(targets)
        current_mcp_subject.set(str(user_id))
        for i in range(1, 13):
            readable = i in visible
            missing = f"Document '{i}' was not found or contains no readable text."
            a, b = [
                await call(g, "fetch_document_content", {"document_ref": str(i)})
                for g in (local, remote)
            ]
            assert (b[0] != missing) == readable == bool(b[1]), (label, i, b)
            # The local reader also returns unindexed text, which MCP never serves.
            assert i == 12 or a[0] == b[0], (label, i, a, b)
            # Version 11 is the historical version of document 1.
            document = 1 if i == 11 else i
            args = {"document_version_id": i, "parent_chunk_id": "P001"}
            a, b = [await call(g, "fetch_parent_context", args) for g in (local, remote)]
            assert a[0] == b[0], (label, i, a, b)
            assert bool(b[1]) == (document in visible and i != 12), (label, i, b)
            args = {"reference": f"DV-2026-{i:05d}"}
            a, b = [await call(g, "lookup_reference", args) for g in (local, remote)]
            assert a == b and {s["document_id"] for s in b[1]} == (
                {i} & visible
            ), (label, i, a, b)
            checks += 3
        for name, args in [
            ("search_documents", {"query": "travel leave", "top_k": 6}),
            ("search_documents", {"query": "canary", "include_historical": True}),
            ("find_documents", {"query": "staff", "limit": 20}),
        ]:
            a, b = [await call(g, name, args) for g in (local, remote)]
            assert a == b, (label, name, a, b)
            found = {s["document_id"] for s in b[1]}
            assert found <= visible and bool(found) == bool(visible), (label, found)
            checks += 1
    print("access", len(matrix), "kinds of user", checks, "comparisons")


def _words(prefix, count):
    return [f"{prefix}{(i * 7919) % 613}" for i in range(count)]


def _edited(words):
    """The same text with about one word in 60 changed."""
    return [w if i % 60 else f"changed{i}" for i, w in enumerate(words)]


MEMO, REPORT = _words("memo", 300), _words("report", 1500)
# id: (owner, clearance, checksum, words, deleted, status). Sources are 21 (memo), 27 and 30 (long).
DUPLICATES = {
    21: (2, "internal", "memo", MEMO, False, "indexed"),
    22: (2, "internal", "memo", MEMO, False, "indexed"),
    23: (2, "internal", "c23", _edited(MEMO), False, "indexed"),
    24: (1, "internal", "c24", _edited(MEMO), False, "indexed"),
    25: (1, "internal", "memo", MEMO, False, "indexed"),
    26: (2, "confidential", "memo", MEMO, False, "indexed"),
    27: (2, "internal", "c27", _words("unrelated", 300), False, "indexed"),
    28: (1, "public", "c28", _edited(MEMO), False, "indexed"),
    29: (2, "internal", "memo", MEMO, True, "indexed"),
    30: (2, "internal", "c30", REPORT, False, "indexed"),
    31: (2, "internal", "c31", _edited(REPORT), False, "indexed"),
    32: (2, "internal", "memo", MEMO, False, "embedding"),
}


async def seed_duplicates(execute):
    from core.dependencies import vector_store
    from langchain_core.documents import Document

    # The earlier fixtures have no extraction. Without one a document cannot be compared, and MCP says so.
    execute("""INSERT INTO document_extractions
        (document_version_id,extractor,full_text,pages,page_count,char_count,is_scanned,created_at)
        SELECT document_version_id,'test',string_agg(content,' ' ORDER BY chunk_index),'[]',1,1,false,now()
        FROM document_chunks GROUP BY 1;""")
    inserts, docs = [], []
    for i, (owner, clearance, checksum, words, deleted, status) in DUPLICATES.items():
        body = " ".join(words)
        inserts.append(f"""INSERT INTO documents (id,title,department_order,series_years,physical_shelf_location,
            is_deleted,document_category_id,created_by_id,clearance_level,created_at)
            VALUES ({i},'Duplicate {i}','DUP-{i}','2026-01-01','A',{deleted},1,{owner},'{clearance}',now());
            INSERT INTO document_version (id,document_id,storage_path,file_name,file_extension,mime_type,
            file_size,checksum,version_number,status,is_current,uploaded_by_id,doc_type,needs_text_review)
            VALUES ({i},{i},'test','dup{i}.pdf','pdf','application/pdf',1,'{checksum}',1,'{status}',true,
            {owner},'other',false);
            INSERT INTO document_extractions
            (document_version_id,extractor,full_text,pages,page_count,char_count,is_scanned,created_at)
            VALUES ({i},'test','{body}','[]',1,{len(body)},false,now())""")
        for idx in range(0, len(words), 150):
            chunk = " ".join(words[idx : idx + 150])
            meta = dict(
                document_id=i,
                document_version_id=i,
                chunk_id=f"C{idx // 150 + 1:03d}",
                page_number=1,
                file_name=f"dup{i}.pdf",
                clearance_level=clearance,
            )
            inserts.append(f"""INSERT INTO document_chunks (document_version_id,start_char_idx,chunk_index,
                content,token_count,vector_id,metadata,created_at,page_number)
                VALUES ({i},0,{idx // 150},'{chunk}',9,{idx // 150},'{json.dumps(meta)}',now(),1)""")
            if status == "indexed":
                docs.append(Document(page_content=chunk, metadata=meta))
    execute(";\n".join(inserts) + ";")
    await vector_store.aadd_documents(docs)


async def compare_duplicates():
    """The archive review must report the same duplicates from MCP as from the local checks."""
    from core.configurations import app_settings
    from core.dependencies import SessionLocal
    from api.models.document import DocumentVersion
    from sqlalchemy import select
    from sqlalchemy.orm import selectinload
    from tools.access.permissions import (
        AccessPrincipal,
        current_access_principal,
        current_allowed_clearance,
        current_target_doc_ids,
    )
    from tools.archiving.archive_tools import _fetch_duplicates_data

    staff = ("public", "internal")
    high = (*staff, "confidential")
    # user, clearance, read_all, read_public, source version, exact IDs, near IDs
    matrix = [
        ("own documents only", 2, staff, False, False, 21, {22, 32}, {23}),
        ("higher clearance", 2, high, False, False, 21, {22, 26, 32}, {23}),
        ("read public", 2, staff, False, True, 21, {22, 32}, {23, 28}),
        ("read all", 2, staff, True, False, 21, {22, 25, 32}, {23, 24, 28}),
        ("unrelated source", 2, staff, False, False, 27, set(), set()),
        ("unrelated, read all", 2, staff, True, False, 27, set(), set()),
        ("long source", 2, staff, False, False, 30, set(), {31}),
    ]

    async def check(source, version):
        app_settings.DUPLICATES_SOURCE = source
        started = time.perf_counter()
        data = await _fetch_duplicates_data(version.id, version)
        return data, (time.perf_counter() - started) * 1000

    def found(data, exact):
        return {
            d["document_id"]
            for d in data["duplicates"]
            if (d["match_type"] == "EXACT_HASH") == exact
        }

    async def load(version_id):
        async with SessionLocal() as session:
            return await session.scalar(
                select(DocumentVersion)
                .where(DocumentVersion.id == version_id)
                .options(selectinload(DocumentVersion.extraction))
            )

    current_target_doc_ids.set(None)
    for label, user_id, levels, read_all, read_public, source, exact, near in matrix:
        current_access_principal.set(
            AccessPrincipal(user_id, levels, read_all, read_public)
        )
        current_allowed_clearance.set(list(levels))
        version = await load(source)
        (a, slow), (b, fast) = [await check(s, version) for s in ("local", "mcp")]
        print(
            f"duplicates [{label}] IDS {len(a['duplicates'])} in {slow:.0f} ms,",
            f"MCP {len(b['duplicates'])} in {fast:.0f} ms, skipped {a['skipped']} / {b['skipped']}",
        )
        for side, data in (("IDS", a), ("MCP", b)):
            assert not data["skipped"], (label, side, data)
            assert found(data, True) == exact, (label, side, data)
            assert found(data, False) == near, (label, side, data)
        kinds = [
            {d["document_id"]: (d["match_type"], d["similarity"]) for d in x["duplicates"]}
            for x in (a, b)
        ]
        assert kinds[0] == kinds[1], (label, kinds)

    # Someone who may not read the source gets "not checked", never "no duplicates".
    current_access_principal.set(AccessPrincipal(1, staff, False, False))
    blocked, _ = await check("mcp", await load(21))
    assert blocked["skipped"] and "No duplicates found" not in blocked["text"], blocked
    print("duplicates", len(matrix), "cases match, and a forbidden source is reported as not checked")


async def _compare(principal, public_principal):
    from tools.registry import LOCAL_RESEARCH_TOOLS, RESEARCH_TOOLS
    from tools.access.permissions import (
        current_access_principal,
        current_allowed_clearance,
        current_target_doc_ids,
    )
    from tools.mcp_client import archive_client, current_mcp_subject, comparison_input
    from mcp import Client
    from core.configurations import app_settings

    current_mcp_subject.set(str(principal.user_id))
    token = current_access_principal.set(public_principal)
    levels_token = current_allowed_clearance.set(list(public_principal.levels))
    assert (await comparison_input("file8.pdf"))[0] == FIXTURES[7][0]
    assert await comparison_input("9") == ("", "")
    current_allowed_clearance.reset(levels_token)
    current_access_principal.reset(token)
    assert (await comparison_input(FIXTURES[1][0]))[0] == FIXTURES[1][0]
    local = {t.name: t for t in LOCAL_RESEARCH_TOOLS}
    remote = {t.name: t for t in RESEARCH_TOOLS}
    assert len(local) == 5 and all(
        remote[name] is not tool for name, tool in local.items()
    )
    async with archive_client() as client:
        schemas = {
            tool.name: tool.input_schema for tool in (await client.list_tools()).tools
        }
        for name, tool in local.items():
            expected = tool.args_schema.model_json_schema()
            # SDK omits generated Pydantic display titles from the wire schema.
            for field in expected["properties"].values():
                field.pop("title", None)
            for key in ("properties", "required", "type"):
                if expected[key] != schemas[name][key]:
                    print(
                        "schema difference",
                        name,
                        key,
                        [
                            (k, v, schemas[name][key].get(k))
                            for k, v in expected[key].items()
                            if v != schemas[name][key].get(k)
                        ]
                        if key == "properties"
                        else schemas[name][key],
                    )
                    raise AssertionError(name)
        forged = await client.call_tool(
            "fetch_document_content",
            {"document_ref": "9", "clearance_levels": ["confidential"]},
        )
        assert forged.is_error
    async with Client(app_settings.MCP_URL) as client:
        assert (
            await client.call_tool("fetch_document_content", {"document_ref": "1"})
        ).is_error

    async def call(group, name, args):
        t = time.perf_counter()
        msg = await group[name].ainvoke(
            {"name": name, "type": "tool_call", "id": "test", "args": args}
        )
        return msg.content, msg.artifact, (time.perf_counter() - t) * 1000

    for name, args in [
        ("fetch_document_content", {"document_ref": "2"}),
        ("fetch_parent_context", {"document_version_id": 2, "parent_chunk_id": "P001"}),
    ]:
        a, b = await call(local, name, args), await call(remote, name, args)
        assert a[0] == b[0] and b[1] and b[1][0]["document_id"] == 2, (a, b)
    history = {"document_version_id": 11, "parent_chunk_id": "P001"}
    current_target_doc_ids.set([1])
    assert (await call(remote, "fetch_parent_context", history))[1][0][
        "document_version_id"
    ] == 11
    current_target_doc_ids.set([2])
    assert not (await call(remote, "fetch_parent_context", history))[1]
    for i, targets in [(9, None), (10, None), (12, None), (1, [2]), (2, [])]:
        current_target_doc_ids.set(targets)
        for name, args in [
            ("fetch_document_content", {"document_ref": str(i)}),
            (
                "fetch_parent_context",
                {"document_version_id": i, "parent_chunk_id": "P001"},
            ),
        ]:
            content, sources, _ = await call(remote, name, args)
            assert not sources and ("not found" in content or "No parent" in content), (
                content
            )
    times = [[], []]
    overlap = []
    citations = texts = relevant = 0
    for category, name, args, targets, expected in cases():
        current_target_doc_ids.set(targets)
        a, b = await call(local, name, args), await call(remote, name, args)
        for i, (body, refs, latency) in enumerate([a, b]):
            times[i].append(latency)
            assert refs and "canary" not in body, (category, i, body[:128])
            assert not any(s["document_version_id"] in (9, 10, 12) for s in refs)
            assert targets is None or all(s["document_id"] in targets for s in refs)
            assert args.get("include_historical") or all(
                s["document_version_id"] != 11 for s in refs
            )

        def keys(refs):
            return [(r["document_version_id"], r["chunk_id"]) for r in refs[:5]]

        left, right = keys(a[1]), keys(b[1])
        overlap.append(len(set(left) & set(right)) / max(len(left), len(right)))
        relevant += any(v == expected for v, _ in right)
        citations += a[1] == b[1]
        texts += a[0] == b[0]
        if a[1] != b[1] or a[0] != b[0]:
            print(
                category,
                args,
                left,
                right,
                "citations",
                a[1] == b[1],
                "text",
                a[0] == b[0],
            )
    n = len(overlap)
    print(
        "schemas",
        len(local),
        "queries",
        n,
        "mean overlap",
        sum(overlap) / n,
        "identical citations",
        citations,
        "identical text",
        texts,
        "expected version in top five",
        relevant,
    )
    for name, samples in zip(("IDS", "MCP"), times):
        print(
            name,
            "p50/p95 ms",
            *[round(sorted(samples)[math.ceil(n * p) - 1], 2) for p in (0.5, 0.95)],
        )
    assert n >= 30 and sum(overlap) / n >= 0.8 and citations == texts == relevant == n


async def main():
    with (
        disposable() as (execute, reader, password),
        tempfile.TemporaryDirectory() as tmp,
    ):
        key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
        private = Path(tmp) / "private.pem"
        public = Path(tmp) / "public.pem"
        private.write_bytes(
            key.private_bytes(
                serialization.Encoding.PEM,
                serialization.PrivateFormat.PKCS8,
                serialization.NoEncryption(),
            )
        )
        public.write_bytes(
            key.public_key().public_bytes(
                serialization.Encoding.PEM,
                serialization.PublicFormat.SubjectPublicKeyInfo,
            )
        )
        os.environ.update(MCP_PRIVATE_KEY_FILE=str(private), MCP_ISSUER="ids")
        digest = await seed(execute, password)
        print("Nomic revision", digest)
        from core.configurations import app_settings

        with server(reader, digest, public) as url:
            app_settings.MCP_URL = url
            await compare(execute)


if __name__ == "__main__":
    asyncio.run(main())
