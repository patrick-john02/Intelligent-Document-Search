from typing import Literal

from pydantic import AwareDatetime, BaseModel, Field


HealthStatus = Literal["healthy", "degraded", "down"]


class ProbeHealth(BaseModel):
    status: HealthStatus = "down"


class PostgresHealth(ProbeHealth):
    latency_ms: float | None = None
    server_version: str | None = None
    database_size_bytes: int | None = None
    active_connections: int | None = None
    idle_connections: int | None = None
    max_connections: int | None = None
    alembic_revision: str | None = None


class SqlAlchemyPoolHealth(BaseModel):
    pool_size: int | None = None
    checked_in: int | None = None
    checked_out: int | None = None
    overflow: int | None = None


class CheckpointerPoolHealth(BaseModel):
    pool_size: int | None = None
    available: int | None = None
    waiting: int | None = None
    max_size: int | None = None


class PoolHealth(BaseModel):
    sqlalchemy: SqlAlchemyPoolHealth
    langgraph_checkpointer: CheckpointerPoolHealth


class VectorCollection(BaseModel):
    name: str
    embedding_count: int


class VectorIndex(BaseModel):
    name: str
    method: Literal["hnsw", "ivfflat"]


class VectorHealth(ProbeHealth):
    extension_installed: bool | None = None
    extension_version: str | None = None
    embedding_provider: Literal["ollama", "cloudflare"]
    embedding_model: str
    expected_dimensions: int | None = None
    detected_dimensions: int | None = None
    dimension_mismatch: bool | None = None
    total_embeddings: int | None = None
    collections: list[VectorCollection] = Field(default_factory=list)
    indexes: list[VectorIndex] = Field(default_factory=list)


class IndexParityHealth(ProbeHealth):
    total_documents: int | None = None
    total_versions: int | None = None
    indexed_versions: int | None = None
    processing_versions: int | None = None
    queued_versions: int | None = None
    failed_versions: int | None = None
    unknown_status_versions: int | None = None
    chunks_count: int | None = None
    parent_chunks_count: int | None = None
    extractions_count: int | None = None
    indexed_versions_without_chunks: int | None = None
    indexed_versions_without_embeddings: int | None = None
    orphaned_embeddings: int | None = None


class TableFootprint(BaseModel):
    name: str
    row_estimate: int
    total_bytes: int
    index_bytes: int


class TableHealth(ProbeHealth):
    items: list[TableFootprint] = Field(default_factory=list)


class RedisHealth(ProbeHealth):
    latency_ms: float | None = None


class DatabaseHealthResponse(BaseModel):
    checked_at: AwareDatetime
    overall_status: HealthStatus
    postgres: PostgresHealth
    pools: PoolHealth
    pgvector: VectorHealth
    index_parity: IndexParityHealth
    tables: list[TableFootprint]
    tables_status: HealthStatus
    redis: RedisHealth
