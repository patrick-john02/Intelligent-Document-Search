from types import SimpleNamespace

import pytest
from fastapi import FastAPI
from httpx import ASGITransport, AsyncClient
from redis.exceptions import TimeoutError as RedisTimeoutError
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy.pool import NullPool

from api.models.document import DocumentAuditLogs
from api.models.users import SystemRole, Users
from api.schema.database_health_schema import DatabaseHealthResponse
from api.views.developer import database_health
from core import database_health as diagnostics
from core.dependencies import get_db
from core.security import create_access_token
from test.session_helpers import TEST_SID, active_session
from test.test_search_api import postgres  # noqa: F401

pytestmark = [pytest.mark.anyio, pytest.mark.security_db]


@pytest.fixture
def anyio_backend():
    return "asyncio"


@pytest.fixture
async def health_api(postgres, monkeypatch):  # noqa: F811
    sessions = async_sessionmaker(postgres, expire_on_commit=False)
    async with postgres.begin() as connection:
        schema = await connection.scalar(text("SELECT current_schema()"))
    # The test owns its schema. The installed vector extension lives in public.
    engine = create_async_engine(postgres.url, connect_args={"server_settings": {"search_path": f"{schema},public"}})
    async with sessions.begin() as db:
        db.add_all([active_session(), SystemRole(id=2, name="Staff")])
    token = create_access_token({"sub": "user1"}, session_id=TEST_SID)

    async def session_scope():
        async with sessions() as db:
            yield db

    app = FastAPI()
    app.include_router(database_health.router, prefix="/api")
    app.dependency_overrides[get_db] = session_scope
    app.dependency_overrides[database_health.get_diagnostics_engine] = lambda: engine

    class RedisProbe:
        attempts = 0
        fail = False

        async def __aenter__(self):
            return self

        async def __aexit__(self, *_):
            pass

        async def ping(self):
            self.attempts += 1
            if self.fail:
                raise RedisTimeoutError("redis://sensitive-host/private-path")
            return True

    redis = RedisProbe()
    config = diagnostics.app_settings
    monkeypatch.setattr(config, "REDIS_URL", "rediss://synthetic:fake-broker-secret@example.test:6380/0?socket_timeout=99")
    monkeypatch.setattr(config, "DATABASE_URL", "postgresql://synthetic:fake-db-secret@example.test/documents")
    monkeypatch.setattr(config, "DOCUMENT_PATH", "C:/sensitive/private-path")
    monkeypatch.setattr(diagnostics, "embedding_model", SimpleNamespace(model="nomic-embed-text"))

    def redis_from_url(url, **options):
        assert "socket_timeout=99" not in url
        assert options["ssl_cert_reqs"] == "required"
        assert options["ssl_check_hostname"] is True
        assert options["socket_timeout"] == 2
        return redis

    monkeypatch.setattr(diagnostics.Redis, "from_url", redis_from_url)
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test/api/") as client:
            yield client, {"Authorization": f"Bearer {token}"}, sessions, postgres, engine, app, redis
    finally:
        await engine.dispose()


async def _set_role(sessions, role: int, superuser: bool) -> None:
    async with sessions.begin() as db:
        user = await db.get(Users, 1)
        user.system_role_id = role
        user.is_superuser = superuser


async def _seed_vectors(engine) -> None:
    collection_name = diagnostics.vector_store.collection_name
    async with engine.begin() as db:
        await db.execute(text("CREATE TABLE alembic_version (version_num text PRIMARY KEY)"))
        await db.execute(text("INSERT INTO alembic_version VALUES ('health-test')"))
        await db.execute(text("CREATE TABLE private_business_data (secret text)"))
        await db.execute(text("""
            CREATE TABLE langchain_pg_collection (uuid uuid PRIMARY KEY, name text NOT NULL)
        """))
        await db.execute(text("""
            CREATE TABLE langchain_pg_embedding (
                collection_id uuid REFERENCES langchain_pg_collection, embedding public.vector, cmetadata jsonb
            )
        """))
        await db.execute(text("""
            INSERT INTO langchain_pg_collection VALUES
                ('00000000-0000-0000-0000-000000000001', :collection_name),
                ('00000000-0000-0000-0000-000000000002', 'previous_collection')
        """), {"collection_name": collection_name})
        await db.execute(text("""
            INSERT INTO langchain_pg_embedding
            SELECT '00000000-0000-0000-0000-000000000001', CAST(:vector AS public.vector),
                   jsonb_build_object('document_version_id', version_id)
            FROM unnest(ARRAY[11,12,31,41,51]) AS version_id
        """), {"vector": "[1," + ",".join(["0"] * 767) + "]"})
        await db.execute(text("""
            INSERT INTO langchain_pg_embedding VALUES
                ('00000000-0000-0000-0000-000000000002', '[1,0,0]', jsonb_build_object('document_version_id', 21)),
                ('00000000-0000-0000-0000-000000000002', '[1,0,0]', jsonb_build_object('document_version_id', 'bad-id'))
        """))
        await db.execute(text("""
            CREATE INDEX test_health_hnsw ON langchain_pg_embedding
            USING hnsw ((embedding::public.vector(768)) public.vector_l2_ops)
            WHERE vector_dims(embedding) = 768
        """))
        await db.execute(text("DELETE FROM document_chunks WHERE document_version_id = 21"))
        await db.execute(text("UPDATE document_version SET status = 'uploaded' WHERE id = 61"))


async def test_database_health_requires_super_admin_and_audits_denial(health_api):
    client, headers, sessions, _, engine, _, redis = health_api
    path = "developer/database/health"
    assert (await client.get(path)).status_code == 401
    for role in (1, 2):
        await _set_role(sessions, role, False)
        assert (await client.get(path, headers=headers)).status_code == 403
    assert redis.attempts == 0

    await _seed_vectors(engine)
    await _set_role(sessions, 2, True)
    response = await client.get(path, headers=headers)
    assert response.status_code == 200, response.text
    assert response.headers["cache-control"] == "no-store"
    health = DatabaseHealthResponse.model_validate_json(response.content)
    assert health.postgres.status == health.pgvector.status == health.redis.status == "healthy"
    assert health.postgres.server_version
    assert health.postgres.alembic_revision == "health-test"
    assert health.pools.sqlalchemy.pool_size == 5
    assert health.pools.langgraph_checkpointer.max_size == 20
    assert health.pgvector.expected_dimensions == health.pgvector.detected_dimensions == 768
    assert health.pgvector.dimension_mismatch is False
    assert health.pgvector.total_embeddings == 7
    assert len(health.pgvector.collections) == 2
    assert any(index.name == "test_health_hnsw" and index.method == "hnsw" for index in health.pgvector.indexes)
    assert health.index_parity.total_versions == 9
    assert (health.index_parity.indexed_versions, health.index_parity.processing_versions,
            health.index_parity.queued_versions, health.index_parity.failed_versions) == (6, 1, 1, 1)
    assert health.index_parity.indexed_versions_without_chunks == 1
    assert health.index_parity.indexed_versions_without_embeddings == 1
    assert health.index_parity.orphaned_embeddings == 1
    assert health.overall_status == "degraded"
    assert "private_business_data" not in {table.name for table in health.tables}
    assert "langchain_pg_embedding" in {table.name for table in health.tables}
    assert redis.attempts == 1
    async with sessions() as db:
        events = (await db.scalars(select(DocumentAuditLogs))).all()
        assert len(events) == 2
        assert all(event.actions == "database_health" and not event.access_granted and event.user_id == 1 for event in events)


async def test_database_health_redis_outage_keeps_postgres_metrics_and_secrets_private(health_api):
    client, headers, sessions, _, engine, _, redis = health_api
    await _seed_vectors(engine)
    await _set_role(sessions, 1, True)
    async with engine.begin() as db:
        await db.execute(text("UPDATE document_version SET status = 'embedding' WHERE id = 21"))
        await db.execute(text("DELETE FROM langchain_pg_embedding WHERE cmetadata->>'document_version_id' = 'bad-id'"))
    baseline = await client.get("developer/database/health", headers=headers)
    assert baseline.json()["overall_status"] == "healthy"
    assert redis.attempts == 1

    redis.fail = True
    response = await client.get("developer/database/health", headers=headers)
    assert response.status_code == 200, response.text
    health = DatabaseHealthResponse.model_validate_json(response.content)
    assert health.redis.status == "down"
    assert health.overall_status == "degraded"
    assert health.postgres.status == health.pgvector.status == "healthy"
    assert health.pgvector.extension_installed is True
    assert redis.attempts == 2

    async with engine.begin() as db:
        await db.execute(text("""
            UPDATE langchain_pg_embedding SET embedding = '[1,0,0]'
            WHERE cmetadata->>'document_version_id' = '11'
        """))
    mixed = await client.get("developer/database/health", headers=headers)
    assert mixed.json()["pgvector"]["status"] == "degraded"
    assert mixed.json()["pgvector"]["dimension_mismatch"] is True
    for value in ("fake-broker-secret", "fake-db-secret", "example.test", "sensitive-host", "private-path"):
        assert value not in response.text


async def test_database_health_missing_vector_tables_and_null_pool(health_api):
    client, headers, sessions, postgres, _, app, _ = health_api
    await _set_role(sessions, 1, True)
    async with postgres.connect() as conn:
        schema = await conn.scalar(text("SELECT current_schema()"))
    null_pool = create_async_engine(
        postgres.url, poolclass=NullPool, connect_args={"server_settings": {"search_path": schema}},
    )
    app.dependency_overrides[database_health.get_diagnostics_engine] = lambda: null_pool
    try:
        response = await client.get("developer/database/health", headers=headers)
    finally:
        await null_pool.dispose()
    assert response.status_code == 200, response.text
    health = DatabaseHealthResponse.model_validate_json(response.content)
    assert health.postgres.status == "healthy"
    assert health.postgres.alembic_revision is None
    assert health.pools.sqlalchemy.pool_size is None
    assert health.pgvector.status == "degraded"
    assert health.pgvector.total_embeddings is None
    assert health.index_parity.total_documents == 8
    assert health.index_parity.indexed_versions_without_embeddings is None
    assert health.redis.status == "healthy"


async def test_database_health_vector_lock_preserves_other_probes(health_api):
    client, headers, sessions, _, engine, _, _ = health_api
    await _set_role(sessions, 1, True)
    await _seed_vectors(engine)
    async with engine.begin() as db:
        await db.execute(text("LOCK TABLE langchain_pg_embedding IN ACCESS EXCLUSIVE MODE"))
        response = await client.get("developer/database/health", headers=headers)
    assert response.status_code == 200, response.text
    health = DatabaseHealthResponse.model_validate_json(response.content)
    assert health.overall_status == "degraded"
    assert health.postgres.status == health.redis.status == "healthy"
    assert health.pgvector.status == "degraded"
    assert health.pgvector.total_embeddings is None
    assert health.index_parity.total_documents == 8
    assert health.index_parity.status == "degraded"
    assert health.index_parity.indexed_versions_without_embeddings is None
