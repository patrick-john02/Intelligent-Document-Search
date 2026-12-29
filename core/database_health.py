"""Bounded diagnostics for the API's database and broker connections."""

import asyncio
from collections import Counter
from collections.abc import Awaitable, Callable
from datetime import datetime, timezone
import logging
from time import perf_counter
from typing import TypeVar
from urllib.parse import urlsplit

from redis.asyncio import Redis
from redis.asyncio.retry import Retry
from redis.backoff import NoBackoff
from redis.exceptions import RedisError
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncConnection, AsyncEngine
from sqlalchemy.pool import QueuePool

from api.models.enums.docs import normalize_upload_status
from api.schema.database_health_schema import (
    CheckpointerPoolHealth, DatabaseHealthResponse, IndexParityHealth, PoolHealth, PostgresHealth,
    ProbeHealth, RedisHealth, SqlAlchemyPoolHealth, TableFootprint, TableHealth, VectorCollection,
    VectorHealth, VectorIndex,
)
from core.configurations import app_settings, embedding_model
from core.dependencies import vector_store
from rag.cloudflare_embedding import CloudflareWorkersAIEmbeddings

logger = logging.getLogger(__name__)
PROBE_TIMEOUT = 2.5
_DIMENSION_SAMPLE_SIZE = 32
_CORE_TABLES = (
    "archive_proposals", "chat_messages", "checkpoints", "document_audit_logs", "document_chunks",
    "document_custody_logs", "document_extractions", "document_parent_chunks", "document_version",
    "documents", "langchain_pg_embedding", "users",
)

Health = TypeVar("Health", bound=ProbeHealth)
_VECTOR_TABLES_EXIST = text("""
    SELECT to_regclass('langchain_pg_collection') IS NOT NULL
       AND to_regclass('langchain_pg_embedding') IS NOT NULL
""")


async def _run_database_probe(
    engine: AsyncEngine,
    probe: Callable[[AsyncConnection, Health], Awaitable[None]],
    result: Health,
) -> Health:
    try:
        async with asyncio.timeout(PROBE_TIMEOUT):
            async with engine.connect() as db:
                await db.execute(text("SET TRANSACTION READ ONLY"))
                await db.execute(text("SET LOCAL statement_timeout = '2000ms'"))
                await db.execute(text("SET LOCAL lock_timeout = '500ms'"))
                await probe(db, result)
    except (TimeoutError, OSError, SQLAlchemyError) as exc:
        if result.status == "healthy":
            result.status = "degraded"
        logger.debug("Database health probe %s unavailable (%s)", probe.__name__, type(exc).__name__)
    return result


async def _postgres(db: AsyncConnection, result: PostgresHealth) -> None:
    started = perf_counter()
    await db.execute(text("SELECT 1"))
    result.latency_ms = round((perf_counter() - started) * 1000, 2)
    result.status = "degraded"

    row = (await db.execute(text("""
        SELECT current_setting('server_version') AS server_version,
               pg_database_size(current_database()) AS database_size_bytes,
               current_setting('max_connections')::int AS max_connections,
               COUNT(*) FILTER (WHERE state = 'active') AS active_connections,
               COUNT(*) FILTER (WHERE state = 'idle') AS idle_connections,
               COUNT(*) FILTER (WHERE state IS NULL) AS hidden_connections
        FROM pg_catalog.pg_stat_activity
        WHERE datname = current_database() AND backend_type = 'client backend'
          AND pid <> pg_backend_pid()
    """))).one()
    result.server_version = row.server_version
    result.database_size_bytes = row.database_size_bytes
    result.max_connections = row.max_connections
    if row.hidden_connections == 0:
        result.active_connections = row.active_connections
        result.idle_connections = row.idle_connections
    if await db.scalar(text("SELECT to_regclass('alembic_version') IS NOT NULL")):
        result.alembic_revision = await db.scalar(text("SELECT version_num FROM alembic_version ORDER BY version_num LIMIT 1"))
    result.status = "healthy"


def _collect_pools(engine: AsyncEngine) -> PoolHealth:
    # The checkpointer is created inside the app's event loop.
    from agents.checkpointer import checkpointer_pool

    pool = engine.pool
    sqlalchemy = SqlAlchemyPoolHealth()
    if isinstance(pool, QueuePool):
        sqlalchemy = SqlAlchemyPoolHealth(
            pool_size=pool.size(), checked_in=pool.checkedin(), checked_out=pool.checkedout(),
            overflow=max(pool.overflow(), 0),
        )
    stats = checkpointer_pool.get_stats()
    return PoolHealth(
        sqlalchemy=sqlalchemy,
        langgraph_checkpointer=CheckpointerPoolHealth(
            pool_size=stats.get("pool_size"), available=stats.get("pool_available"),
            waiting=stats.get("requests_waiting"), max_size=checkpointer_pool.max_size,
        ),
    )


def _vector_configuration() -> VectorHealth:
    provider = "cloudflare" if isinstance(embedding_model, CloudflareWorkersAIEmbeddings) else "ollama"
    dimensions = {
        ("cloudflare", "@cf/qwen/qwen3-embedding-0.6b"): 1024,
        ("ollama", "nomic-embed-text"): 768,
    }
    return VectorHealth(
        embedding_provider=provider,
        embedding_model=embedding_model.model,
        expected_dimensions=dimensions.get((provider, embedding_model.model.removesuffix(":latest"))),
    )


async def _pgvector(db: AsyncConnection, result: VectorHealth) -> None:
    result.extension_version = await db.scalar(text("SELECT extversion FROM pg_catalog.pg_extension WHERE extname = 'vector'"))
    result.extension_installed = result.extension_version is not None
    result.status = "degraded"
    if not result.extension_installed or not await db.scalar(_VECTOR_TABLES_EXIST):
        return

    rows = (await db.execute(text("""
        WITH counts AS (
            SELECT collection_id, COUNT(*) AS embedding_count
            FROM langchain_pg_embedding GROUP BY collection_id
        )
        SELECT c.name, COALESCE(e.embedding_count, 0) AS embedding_count
        FROM langchain_pg_collection c FULL JOIN counts e ON e.collection_id = c.uuid
        ORDER BY c.name
    """))).all()
    result.total_embeddings = sum(row.embedding_count for row in rows)
    result.collections = [
        VectorCollection(name=row.name, embedding_count=row.embedding_count) for row in rows if row.name is not None
    ]
    indexes = (await db.execute(text("""
        SELECT i.relname AS name, am.amname AS method
        FROM pg_catalog.pg_index ix
        JOIN pg_catalog.pg_class i ON i.oid = ix.indexrelid
        JOIN pg_catalog.pg_am am ON am.oid = i.relam
        WHERE ix.indrelid = to_regclass('langchain_pg_embedding')
          AND ix.indisvalid AND ix.indisready AND am.amname IN ('hnsw', 'ivfflat')
        ORDER BY i.relname
    """))).mappings()
    result.indexes = [VectorIndex.model_validate(index) for index in indexes]
    collection_name = vector_store.collection_name
    active_collection = next((row for row in rows if row.name == collection_name), None)
    if active_collection is None:
        return
    if active_collection.embedding_count == 0:
        result.status = "healthy" if result.expected_dimensions is not None else "degraded"
        return

    observed = set((await db.scalars(text("""
        SELECT DISTINCT vector_dims(sample.embedding)
        FROM (
            SELECT e.embedding
            FROM langchain_pg_embedding e
            JOIN langchain_pg_collection c ON c.uuid = e.collection_id
            WHERE c.name = :collection AND e.embedding IS NOT NULL
            LIMIT :sample_size
        ) sample
    """), {"collection": collection_name, "sample_size": _DIMENSION_SAMPLE_SIZE})).all())
    if len(observed) == 1:
        result.detected_dimensions = next(iter(observed))
    if len(observed) > 1:
        result.dimension_mismatch = True
    elif observed and result.expected_dimensions is not None:
        result.dimension_mismatch = observed != {result.expected_dimensions}
    if result.dimension_mismatch is False:
        result.status = "healthy"


async def _index_parity(db: AsyncConnection, result: IndexParityHealth) -> None:
    status_counts = (await db.execute(text("""
        SELECT CASE WHEN status LIKE 'failed:%' THEN 'failed' ELSE status END AS raw_status,
               COUNT(*) AS versions
        FROM document_version GROUP BY 1
    """))).all()
    counts: Counter[str] = Counter()
    for raw_status, versions in status_counts:
        counts[normalize_upload_status(raw_status)] += versions
    result.total_versions = sum(counts.values())
    result.indexed_versions = counts["indexed"]
    result.processing_versions = counts["processing"]
    result.queued_versions = counts["queued"]
    result.failed_versions = counts["failed"]
    result.unknown_status_versions = counts["unknown"]
    result.status = "degraded"

    row = (await db.execute(text("""
        SELECT
            (SELECT COUNT(*) FROM documents) AS total_documents,
            (SELECT COUNT(*) FROM document_chunks) AS chunks_count,
            (SELECT COUNT(*) FROM document_parent_chunks) AS parent_chunks_count,
            (SELECT COUNT(*) FROM document_extractions) AS extractions_count,
            (SELECT COUNT(*) FROM document_version v
             WHERE v.status = 'indexed'
               AND NOT EXISTS (SELECT 1 FROM document_chunks c WHERE c.document_version_id = v.id)
            ) AS indexed_versions_without_chunks
    """))).one()
    result.total_documents = row.total_documents
    result.chunks_count = row.chunks_count
    result.parent_chunks_count = row.parent_chunks_count
    result.extractions_count = row.extractions_count
    result.indexed_versions_without_chunks = row.indexed_versions_without_chunks

    if not await db.scalar(_VECTOR_TABLES_EXIST):
        return
    vector_counts = (await db.execute(text("""
        WITH active_collection AS (
            SELECT uuid FROM langchain_pg_collection WHERE name = :collection
        ), version_embeddings AS (
            SELECT e.cmetadata->>'document_version_id' AS version_id, COUNT(*) AS embedding_count,
                   BOOL_OR(a.uuid IS NOT NULL AND e.embedding IS NOT NULL) AS has_active_embedding
            FROM langchain_pg_embedding e
            LEFT JOIN active_collection a ON a.uuid = e.collection_id
            GROUP BY e.cmetadata->>'document_version_id'
        )
        SELECT EXISTS (SELECT 1 FROM active_collection) AS collection_available,
               COUNT(*) FILTER (
                   WHERE v.status = 'indexed' AND NOT COALESCE(e.has_active_embedding, FALSE)
               ) AS missing_embeddings,
               COALESCE(SUM(e.embedding_count) FILTER (WHERE v.id IS NULL), 0)::bigint AS orphaned_embeddings
        FROM document_version v FULL JOIN version_embeddings e ON v.id::text = e.version_id
    """), {"collection": vector_store.collection_name})).one()
    result.orphaned_embeddings = vector_counts.orphaned_embeddings
    if vector_counts.collection_available:
        result.indexed_versions_without_embeddings = vector_counts.missing_embeddings
        if not (result.indexed_versions_without_chunks or result.indexed_versions_without_embeddings
                or result.orphaned_embeddings or result.unknown_status_versions):
            result.status = "healthy"


async def _tables(db: AsyncConnection, result: TableHealth) -> None:
    rows = (await db.execute(text("""
        SELECT relname AS name, n_live_tup AS row_estimate,
               pg_total_relation_size(relid) AS total_bytes,
               pg_indexes_size(relid) AS index_bytes
        FROM pg_catalog.pg_stat_user_tables
        WHERE relname = ANY(CAST(:tables AS text[])) AND pg_table_is_visible(relid)
        ORDER BY relname
    """), {"tables": list(_CORE_TABLES)})).mappings()
    result.items = [TableFootprint.model_validate(row) for row in rows]
    result.status = "healthy" if result.items else "degraded"


async def _redis() -> RedisHealth:
    try:
        async with asyncio.timeout(PROBE_TIMEOUT):
            address = urlsplit(app_settings.REDIS_URL)
            if address.scheme not in ("redis", "rediss") or not address.hostname:
                return RedisHealth()
            # Redis URL parameters take precedence over keyword arguments in redis-py.
            # PING is database-independent, so omit parameters and enforce the probe's own options.
            tls = {"ssl_cert_reqs": "required", "ssl_check_hostname": True} if address.scheme == "rediss" else {}
            async with Redis.from_url(
                address._replace(query="", fragment="").geturl(),
                socket_connect_timeout=2, socket_timeout=2, retry=Retry(NoBackoff(), 0),
                health_check_interval=0, lib_name=None, lib_version=None, **tls,
            ) as client:
                started = perf_counter()
                if await client.ping():
                    return RedisHealth(status="healthy", latency_ms=round((perf_counter() - started) * 1000, 2))
    except (RedisError, TimeoutError, OSError, ValueError) as exc:
        logger.debug("Redis health probe unavailable (%s)", type(exc).__name__)
    return RedisHealth()


async def database_health(engine: AsyncEngine) -> DatabaseHealthResponse:
    checked_at = datetime.now(timezone.utc)
    pools = _collect_pools(engine)
    postgres, pgvector, index_parity, tables, redis = await asyncio.gather(
        _run_database_probe(engine, _postgres, PostgresHealth()),
        _run_database_probe(engine, _pgvector, _vector_configuration()),
        _run_database_probe(engine, _index_parity, IndexParityHealth()),
        _run_database_probe(engine, _tables, TableHealth()),
        _redis(),
    )
    statuses = (postgres.status, pgvector.status, index_parity.status, tables.status, redis.status)
    overall = "down" if postgres.status == "down" else "healthy" if all(
        status == "healthy" for status in statuses
    ) else "degraded"
    return DatabaseHealthResponse(
        checked_at=checked_at, overall_status=overall, postgres=postgres, pools=pools, pgvector=pgvector,
        index_parity=index_parity, tables=tables.items, tables_status=tables.status, redis=redis,
    )
