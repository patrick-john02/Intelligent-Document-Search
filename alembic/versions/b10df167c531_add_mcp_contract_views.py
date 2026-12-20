"""Expose indexed IDS document data through the read-only MCP v1 contract.

LangChain owns its tables. See deployment/database/README.md for fresh installs.
"""

from alembic import op

revision = "b10df167c531"
down_revision = "ab32cd620ad7"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        DO $$
        BEGIN
            IF NOT EXISTS (SELECT FROM pg_extension WHERE extname = 'vector')
                OR to_regclass('public.langchain_pg_collection') IS NULL
                OR to_regclass('public.langchain_pg_embedding') IS NULL THEN
                RAISE EXCEPTION 'Initialize pgvector and the IDS PGVector collection first. See deployment/database/README.md';
            END IF;
        END $$;
    """)
    op.execute("CREATE SCHEMA mcp_contract")
    op.execute("REVOKE ALL ON SCHEMA mcp_contract FROM PUBLIC")
    # Never infer model identity from the current environment or vector length.
    op.execute("""
        CREATE TABLE mcp_contract.embedding_model_registry (
            collection_id uuid PRIMARY KEY,
            collection_name text NOT NULL UNIQUE CHECK (btrim(collection_name) <> ''),
            provider text NOT NULL CHECK (btrim(provider) <> ''),
            model_id text NOT NULL CHECK (btrim(model_id) <> ''),
            model_revision text NOT NULL CHECK (btrim(model_revision) <> ''),
            embedding_dimension integer NOT NULL CHECK (embedding_dimension > 0),
            normalization text NOT NULL CHECK (btrim(normalization) <> ''),
            query_prefix text NOT NULL DEFAULT '',
            document_prefix text NOT NULL DEFAULT '',
            distance_metric text NOT NULL CHECK (distance_metric IN ('cosine', 'l2', 'inner_product')),
            is_active boolean NOT NULL DEFAULT false,
            verified_at timestamptz,
            created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
            CHECK (NOT is_active OR verified_at IS NOT NULL)
        )
    """)
    op.execute("""
        CREATE UNIQUE INDEX uq_mcp_single_active_embedding_model
        ON mcp_contract.embedding_model_registry (is_active) WHERE is_active
    """)
    op.execute("""
        CREATE VIEW mcp_contract.v1_document_versions AS
        SELECT d.id AS document_id, dv.id AS document_version_id,
               d.title, dv.file_name, d.department_order, d.series_years,
               dv.version_number, dv.doc_type, dv.classification_status,
               lower(d.clearance_level::text) AS clearance_level,
               dv.is_current, d.is_deleted, dv.status, dv.needs_text_review, dv.text_verified
        FROM public.documents d
        JOIN public.document_version dv ON dv.document_id = d.id
        WHERE d.is_deleted = false AND dv.status = 'indexed'
    """)
    op.execute("""
        CREATE VIEW mcp_contract.v1_chunks AS
        SELECT c.id AS chunk_row_id, v.document_id, c.document_version_id,
               coalesce(nullif(c.metadata->>'chunk_id', ''), c.id::text) AS chunk_id,
               c.chunk_index, c.content, c.page_number, c.token_count, c.parent_chunk_id,
               c.search_vector, c.metadata->>'section_title' AS section_title,
               c.metadata->>'chunk_type' AS chunk_type,
               jsonb_strip_nulls(jsonb_build_object(
                   'chunk_id', c.metadata->>'chunk_id',
                   'section_title', c.metadata->>'section_title',
                   'chunk_type', c.metadata->>'chunk_type',
                   'parent_chunk_id', c.parent_chunk_id
               )) AS metadata
        FROM public.document_chunks c
        JOIN mcp_contract.v1_document_versions v USING (document_version_id)
    """)
    op.execute("""
        CREATE VIEW mcp_contract.v1_parent_chunks AS
        SELECT p.id AS parent_row_id, v.document_id, p.document_version_id,
               p.parent_id, p.section_title, p.content, p.page_number, p.token_count,
               jsonb_strip_nulls(jsonb_build_object(
                   'section_title', p.section_title,
                   'page_number', p.page_number,
                   'parent_id', p.parent_id
               )) AS metadata
        FROM public.document_parent_chunks p
        JOIN mcp_contract.v1_document_versions v USING (document_version_id)
    """)
    op.execute("""
        CREATE VIEW mcp_contract.v1_embedding_model AS
        SELECT r.collection_id, r.collection_name, r.provider, r.model_id,
               r.model_revision, r.embedding_dimension, r.normalization,
               r.query_prefix, r.document_prefix, r.distance_metric, r.verified_at
        FROM mcp_contract.embedding_model_registry r
        JOIN public.langchain_pg_collection c
          ON c.uuid = r.collection_id AND c.name = r.collection_name
        WHERE r.is_active AND r.verified_at IS NOT NULL
    """)
    # Compare JSON identifiers as text so malformed or overflowing IDs cannot
    # break a search. The typed IDs and citation fields come from IDS.
    op.execute("""
        CREATE VIEW mcp_contract.v1_chunk_embeddings AS
        SELECT e.id AS embedding_id, e.collection_id, c.document_id, c.document_version_id,
               c.chunk_id, c.chunk_index, c.page_number, c.parent_chunk_id,
               c.section_title, c.chunk_type, c.content, e.embedding
        FROM public.langchain_pg_embedding e
        JOIN mcp_contract.v1_embedding_model m USING (collection_id)
        JOIN mcp_contract.v1_chunks c
          ON c.document_version_id::text = e.cmetadata->>'document_version_id'
         AND c.document_id::text = e.cmetadata->>'document_id'
         AND c.chunk_id = e.cmetadata->>'chunk_id'
        WHERE e.embedding IS NOT NULL
          AND public.vector_dims(e.embedding) = m.embedding_dimension
          AND e.document = c.content
    """)
    op.execute("REVOKE ALL ON ALL TABLES IN SCHEMA mcp_contract FROM PUBLIC")


def downgrade() -> None:
    op.execute("LOCK TABLE mcp_contract.embedding_model_registry IN ACCESS EXCLUSIVE MODE")
    op.execute("""
        DO $$
        BEGIN
            IF EXISTS (SELECT FROM mcp_contract.embedding_model_registry) THEN
                RAISE EXCEPTION 'Preserve embedding registry data before downgrading the MCP contract';
            END IF;
        END $$;
    """)
    op.execute("DROP VIEW mcp_contract.v1_chunk_embeddings")
    op.execute("DROP VIEW mcp_contract.v1_embedding_model")
    op.execute("DROP VIEW mcp_contract.v1_parent_chunks")
    op.execute("DROP VIEW mcp_contract.v1_chunks")
    op.execute("DROP VIEW mcp_contract.v1_document_versions")
    op.execute("DROP TABLE mcp_contract.embedding_model_registry")
    op.execute("DROP SCHEMA mcp_contract")
