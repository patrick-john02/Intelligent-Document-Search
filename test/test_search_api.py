import asyncio
import logging
import os
from datetime import date, datetime
from types import SimpleNamespace
from uuid import uuid4

import pytest
from alembic.config import Config
from alembic.migration import MigrationContext
from alembic.operations import Operations
from alembic.script import ScriptDirectory
from fastapi import FastAPI
from httpx import ASGITransport, AsyncClient
from sqlalchemy import text
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from api.models.base import Base
from api.views import search


pytestmark = [pytest.mark.anyio, pytest.mark.security_db]
PREFIX = "/api/search"
NOW = datetime(2026, 11, 2, 9, 15)
QUERY = "municipal penalties"


@pytest.fixture
def anyio_backend():
    return "asyncio"


async def _seed(db):
    async def insert(table, **values):
        await db.execute(Base.metadata.tables[table].insert().values(**values))

    await insert("system_role", id=1, name="Test role")
    for user_id in (1, 2):
        name = f"user{user_id}"
        await insert(
            "users", id=user_id, username=name, password="synthetic",
            first_name=name, middle_name="", last_name=name, email=f"{name}@example.test",
            birth_date=date(1990, 1, 1), position="staff", employee_number=name,
            office="test", division="test", is_active=True, is_superuser=False,
            system_role_id=1, created_at=NOW,
        )
    for category_id in range(1, 5):
        await insert("document_category", id=category_id, name=f"Category {category_id}", created_at=NOW)

    documents = [
        (1, 1, 2, "public", "indexed", "pdf"),
        (2, 2, 1, "internal", "indexed", "docx"),
        (3, 1, 2, "internal", "indexed", "pdf"),
        (4, 3, 1, "confidential", "indexed", "pdf"),
        (5, 3, 2, "secret", "indexed", "pdf"),
        (6, 1, 1, "public", "indexed", "pdf"),
        (7, 2, 1, "public", "embedding", "csv"),
        (8, 4, 1, "public", "failed: OCR", "bin"),
    ]
    for doc_id, category, owner, clearance, status, extension in documents:
        await insert(
            "documents", id=doc_id, document_category_id=category, created_by_id=owner,
            clearance_level=clearance, is_deleted=doc_id == 6, title=(
                'the ledger % _ \\' if doc_id == 7 else "Archive"
            ),
            series_years=date(2024 if doc_id != 2 else 2023, 1, 1),
            department_order=f"REF-{doc_id}", created_at=NOW,
            physical_shelf_location="Cabinet A \u2022 Shelf 2",
        )
        versions = (1, 2) if doc_id == 1 else (1,)
        for number in versions:
            version_id = doc_id * 10 + number
            await insert(
                "document_version", id=version_id, document_id=doc_id, version_number=number,
                status=status, is_current=True, file_name=f"file.{extension}",
                file_extension=extension, storage_path=f"test/{version_id}",
                mime_type="application/octet-stream", file_size=100, checksum=str(version_id),
                uploaded_by_id=owner, doc_type="Order" if doc_id != 8 else None,
            )
            for index in range(4 if version_id == 12 else 1):
                await insert(
                    "document_chunks", id=version_id * 10 + index,
                    document_version_id=version_id, start_char_idx=0, chunk_index=index,
                    content="Municipal penalties apply to this filing.",
                    page_number=5 + index, token_count=7, vector_id=version_id * 10 + index,
                    metadata={"section_title": "Rules"}, created_at=NOW,
                )
    for tag_id, confidence in [(1, 0.5), (2, 0.9)]:
        await insert("document_tag", id=tag_id, name=f"Tag {tag_id}", created_at=NOW)
        await insert(
            "document_tag_assignments", document_id=1, document_tag_id=tag_id,
            confidence_score=confidence, created_at=NOW,
        )

    # API writes after synthetic rows must start above the manually inserted identifiers.
    for table in ("documents", "document_version", "document_category"):
        await db.execute(text(
            f"SELECT setval(pg_get_serial_sequence('{table}', 'id'), (SELECT max(id) FROM {table}))"
        ))


@pytest.fixture
async def postgres():
    url = os.getenv("TEST_DATABASE_URL")
    if not url:
        pytest.skip("requires TEST_DATABASE_URL for disposable PostgreSQL")
    schema = f"search_test_{uuid4().hex}"
    engine = create_async_engine(url, connect_args={"server_settings": {"search_path": schema}})
    try:
        async with engine.begin() as db:
            await db.execute(text(f"CREATE SCHEMA {schema}"))
            await db.run_sync(Base.metadata.create_all)
            await _seed(db)
        yield engine
    finally:
        async with engine.begin() as db:
            await db.execute(text(f"DROP SCHEMA IF EXISTS {schema} CASCADE"))
        await engine.dispose()


@pytest.fixture
async def search_client(postgres):
    app = FastAPI()
    app.include_router(search.router, prefix="/api")
    sessions = async_sessionmaker(postgres)
    user = SimpleNamespace(id=1, is_superuser=True, system_role=None)

    async def get_db():
        async with sessions() as db:
            yield db

    app.dependency_overrides[search.get_db] = get_db
    app.dependency_overrides[search.get_current_active_user] = lambda: user
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        yield client, user


@pytest.mark.parametrize(("grant", "superuser", "expected"), [
    (None, False, {2, 7, 8}),
    ("document:read_public", False, {1, 2, 7, 8}),
    ("documents:read_public", False, {1, 2, 7, 8}),
    ("documents.read_all", False, {1, 2, 3, 7, 8}),
    ("documents:read_all", False, {1, 2, 3, 7, 8}),
    (None, True, {2, 4, 7, 8}),
])
async def test_visibility_applies_to_results_facets_and_passages(search_client, grant, superuser, expected):
    client, user = search_client
    user.is_superuser = superuser
    user.system_role = SimpleNamespace(
        role_permissions=[SimpleNamespace(permission_name=grant)] if grant else [],
    )
    response = await client.post(f"{PREFIX}/documents", json={})
    assert response.status_code == 200, response.text
    body = response.json()
    assert {doc["document_id"] for doc in body["results"]} == expected
    assert all(doc["score"] == 0 and doc["matches"] == [] for doc in body["results"])
    assert body["total"] == len(expected)
    assert sum(bucket["count"] for bucket in body["facets"]["clearance"]) == len(expected)
    for doc_id in (4, 5, 6):
        passages = await client.post(
            f"{PREFIX}/documents/{doc_id}/matches",
            json={"version_id": doc_id * 10 + 1, "query": QUERY},
        )
        assert passages.status_code == (200 if doc_id in expected else 404)


async def test_ranked_matches_result_fields_and_self_excluding_facets(search_client):
    client, _ = search_client
    payload = {"query": QUERY, "filters": {"category_id": 1, "file_type": "pdf"}}
    response = await client.post(f"{PREFIX}/documents", json=payload)
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["total"] == 2
    assert {bucket["value"]: bucket["count"] for bucket in body["facets"]["category_id"]} == {
        "1": 2, "3": 2,
    }
    assert (await client.post(f"{PREFIX}/facets", json=payload)).json() == {
        "facets": body["facets"], "total": body["total"]
    }
    first, second = body["results"]
    assert first["version_id"] == 12
    assert first["created_at"] == NOW.isoformat()
    assert first["cabinet"] == "Cabinet A"
    assert first["ingestion_stage"] == "indexed"
    assert first["match_type"] == "keyword" and first["score"] > 0
    assert second["is_scanned"] is False and second["ocr_score"] is None
    assert [tag["confidence"] for tag in first["tags"]] == [0.9, 0.5]
    assert second["tags"] == []
    assert first["match_count"] == 4
    assert [passage["page_number"] for passage in first["matches"]] == [5, 6, 7]
    path = f"{PREFIX}/documents/1/matches"
    response = await client.post(path, json={"version_id": 12, "query": QUERY, "page_size": 3})
    assert response.json()["next_offset"] == 3
    response = await client.post(path, json={"version_id": 12, "query": QUERY, "offset": 3})
    assert [match["page_number"] for match in response.json()["matches"]] == [8]
    assert (await client.post(path, json={"version_id": 11, "query": QUERY})).status_code == 404


async def test_search_excerpts_highlight_cleaned_text_and_share_passage_metadata(search_client, postgres):
    client, _ = search_client
    chunks = Base.metadata.tables["document_chunks"]
    noisy_text = (
        "UNRELATED LETTERHEAD and archival notice. "
        + "The opening section describes the document schedule and the issuing office. " * 8
        + "The notice states that 📄 [[WHAT]]: | [?penalties?] apply to the next filing "
        + "and sets the municipal records procedure. " * 15
        + "The last provision records [?penalties] | for repeated omissions in this report."
    )
    async with postgres.begin() as db:
        await db.execute(
            chunks.update().where(chunks.c.id == 120).values(
                content=noisy_text,
                page_number=None,
                metadata={"page_number": 3, "section_title": "Rules"},
            )
        )
        await db.execute(
            chunks.update().where(chunks.c.id == 121).values(
                content="The rules cover [[references]] \x02local\x03 and [?penalties].",
                page_number=None,
                metadata={"page_number": "N/A"},
            )
        )
        await db.execute(
            chunks.update().where(chunks.c.id == 122).values(metadata={"page_number": "999"})
        )
        await db.execute(
            Base.metadata.tables["document_extractions"].insert().values(
                document_version_id=12, extractor="test", full_text=noisy_text,
                page_count=10, is_scanned=True, ocr_score=0.78, created_at=NOW,
            )
        )

    response = await client.post(
        f"{PREFIX}/documents", json={"query": "penalty", "filters": {"tag_id": 1}},
    )
    assert response.status_code == 200, response.text
    result, = response.json()["results"]
    assert result["is_scanned"] is True and result["ocr_score"] == 0.78
    included = {passage["chunk_id"]: passage for passage in result["matches"]}

    path = f"{PREFIX}/documents/1/matches"
    response = await client.post(path, json={"version_id": 12, "query": "penalty", "page_size": 3})
    assert response.status_code == 200, response.text
    page = response.json()
    assert page["matches"] == result["matches"]
    assert page["next_offset"] == 3
    response = await client.post(path, json={"version_id": 12, "query": "penalty", "offset": 3})
    assert response.status_code == 200, response.text
    included.update({passage["chunk_id"]: passage for passage in response.json()["matches"]})
    assert included[120]["page_number"] == 3
    assert included[121]["page_number"] is None
    assert included[122]["page_number"] == 7

    excerpt = included[120]["excerpt"]
    assert "UNRELATED LETTERHEAD" not in excerpt
    assert "📄 [[WHAT]]: penalties" in excerpt
    assert " … " in excerpt
    assert "[?" not in excerpt and "|" not in excerpt
    assert "[[references]] local" in included[121]["excerpt"]
    assert "\x02" not in included[121]["excerpt"] and "\x03" not in included[121]["excerpt"]
    assert len(included[120]["highlights"]) == 2
    for passage in included.values():
        encoded = passage["excerpt"].encode("utf-16-le")
        assert passage["highlights"]
        for span in passage["highlights"]:
            assert encoded[span["start"] * 2:span["end"] * 2].decode("utf-16-le") == "penalties"


async def test_query_edge_cases_filters_and_pagination(search_client):
    client, _ = search_client

    async def results(**payload):
        response = await client.post(f"{PREFIX}/documents", json=payload)
        assert response.status_code == 200, response.text
        return response.json()

    for query in ("the", "the ledger %", "ledger % _", "% _ \\"):
        rows = (await results(query=query))["results"]
        assert len(rows) == 1, query
        row = rows[0]
        assert row["document_id"] == 7 and row["match_type"] == "metadata"
        assert row["status"] == "processing" and row["ingestion_stage"] == "embedding"
    assert (await results(query='"municipal penalties"'))["total"] == 5
    assert (await results(query='"the ledger'))["total"] == 0
    assert (await results(query="REF-1"))["results"][0]["match_type"] == "exact_reference"
    all_filters = {
        "category_id": 1, "clearance": "public", "cabinet": "Cabinet A", "file_type": "pdf",
        "status": "indexed", "doc_type": "Order", "tag_id": 1,
        "from_date": "2024-01-01", "to_date": "2024-12-31",
    }
    assert [row["document_id"] for row in (await results(filters=all_filters))["results"]] == [1]
    assert (await results(filters={"status": "failed"}))["results"][0]["document_id"] == 8
    for sort in ("relevance", "newest", "oldest", "title"):
        expected = [row["document_id"] for row in (await results(sort=sort))["results"]]
        actual = []
        for offset in range(0, len(expected), 2):
            page = await results(sort=sort, offset=offset, page_size=2)
            actual.extend(row["document_id"] for row in page["results"])
            assert page["has_more"] == (offset + 2 < len(expected))
        assert actual == expected
    page = await results(offset=10_000)
    assert page["results"] == [] and page["total"] == 7 and page["next_offset"] is None


async def test_saved_search_crud_ownership_and_legacy_rows(search_client, postgres, caplog):
    client, user = search_client
    path = f"{PREFIX}/saved"
    payload = {"name": "Filings", "criteria": {"query": QUERY}}
    created = await client.post(path, json=payload)
    assert created.status_code == 201, created.text
    assert created.json()["criteria"]["schema_version"] == 1
    resource = f"{path}/{created.json()['id']}"
    assert (await client.post(path, json=payload)).status_code == 409
    second = await client.post(path, json={**payload, "name": "Other"})
    assert second.status_code == 201
    assert (await client.patch(resource, json={"name": "Other"})).status_code == 409
    assert (await client.patch(resource, json={"name": "New"})).status_code == 200

    async with postgres.begin() as db:
        await db.execute(Base.metadata.tables["saved_search"].insert(), [
            {"user_id": 1, "name": "Legacy", "criteria": {
                "query": "x", "unknown": True, "filters": {"unknown": True},
            }},
            {"user_id": 1, "name": "Invalid", "criteria": {"sort": "invalid"}},
        ])
    with caplog.at_level(logging.WARNING):
        saved = (await client.get(path)).json()
    assert {entry["name"] for entry in saved} == {"New", "Other", "Legacy"}
    legacy = next(entry for entry in saved if entry["name"] == "Legacy")
    assert legacy["criteria"]["query"] == "x"
    assert "unknown" not in legacy["criteria"]["filters"]
    assert "Skipping invalid saved search" in caplog.text

    user.id = 2
    assert (await client.get(path)).json() == []
    assert (await client.patch(resource, json={"name": "New"})).status_code == 404
    assert (await client.delete(resource)).status_code == 404
    assert (await client.post(path, json=payload)).status_code == 201
    user.id = 1
    assert (await client.delete(resource)).status_code == 204
    assert (await client.delete(resource)).status_code == 404


async def test_saved_search_cap_is_safe_for_concurrent_creates(search_client, monkeypatch):
    client, _ = search_client
    monkeypatch.setattr(search, "MAX_SAVED_SEARCHES", 1)
    replies = await asyncio.gather(*(
        client.post(f"{PREFIX}/saved", json={"name": name, "criteria": {}})
        for name in ("First", "Second")
    ))
    assert sorted(reply.status_code for reply in replies) == [201, 409]
    rejected = next(reply for reply in replies if reply.status_code == 409)
    assert rejected.json()["detail"] == "Saved search limit reached"


async def test_saved_search_migration_handles_duplicates_and_name_collisions(postgres):
    migration = ScriptDirectory.from_config(Config("alembic.ini")).get_revision("f35b8df6bd19").module

    def run(connection):
        with Operations.context(MigrationContext.configure(connection)):
            migration.downgrade()
            table = Base.metadata.tables["saved_search"]
            connection.execute(table.insert(), [
                {"id": 1, "user_id": 1, "name": "x" * 100, "criteria": {}},
                {"id": 2, "user_id": 1, "name": "x" * 100, "criteria": {}},
                {"id": 3, "user_id": 1, "name": "x" * 96 + " (2)", "criteria": {}},
                {"id": 4, "user_id": 2, "name": "x" * 100, "criteria": {}},
            ])
            migration.upgrade()
            migration.downgrade()
            migration.upgrade()
            assert connection.scalars(table.select().with_only_columns(table.c.name).order_by(table.c.id)).all() == [
                "x" * 100, "x" * 94 + " (2-1)", "x" * 96 + " (2)", "x" * 100,
            ]

    async with postgres.begin() as db:
        await db.run_sync(run)
