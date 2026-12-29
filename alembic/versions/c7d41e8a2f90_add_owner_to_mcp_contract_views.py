"""Expose the document owner to the MCP contract, so MCP can enforce ownership.

New columns go at the end of each view, which keeps existing grants, dependent
views and older readers working.

Revision ID: c7d41e8a2f90
Revises: ddd908abb353
Create Date: 2026-12-29
"""

from alembic import op

revision = "c7d41e8a2f90"
down_revision = "ddd908abb353"
branch_labels = None
depends_on = None


def _replace_views(document_owner: str, source_owner: str, candidate_owner: str) -> None:
    op.execute(f"""
        CREATE OR REPLACE VIEW mcp_contract.v1_document_versions AS
        SELECT d.id AS document_id, dv.id AS document_version_id,
               d.title, dv.file_name, d.department_order, d.series_years,
               dv.version_number, dv.doc_type, dv.classification_status,
               lower(d.clearance_level::text) AS clearance_level,
               dv.is_current, d.is_deleted, dv.status, dv.needs_text_review, dv.text_verified,
               {document_owner} AS owner_id
        FROM public.documents d
        JOIN public.document_version dv ON dv.document_id = d.id
        WHERE d.is_deleted = false AND dv.status = 'indexed'
    """)
    op.execute("""
        CREATE OR REPLACE VIEW mcp_contract.v1_duplicate_inputs AS
        SELECT v.document_id, v.document_version_id, v.title, v.file_name,
               v.clearance_level, v.is_current,
               (dv.checksum IS NOT NULL AND btrim(dv.checksum) <> '') AS has_checksum,
               e.full_text,
               v.owner_id
        FROM mcp_contract.v1_document_versions v
        JOIN public.document_version dv ON dv.id = v.document_version_id
        LEFT JOIN public.document_extractions e ON e.document_version_id = v.document_version_id
    """)
    op.execute(f"""
        CREATE OR REPLACE VIEW mcp_contract.v1_exact_duplicate_pairs AS
        SELECT source.id AS source_version_id,
               source.document_id AS source_document_id,
               lower(sd.clearance_level::text) AS source_clearance,
               candidate.id AS candidate_version_id,
               candidate.document_id AS candidate_document_id,
               candidate.file_name, cd.title,
               lower(cd.clearance_level::text) AS candidate_clearance,
               {source_owner} AS source_owner_id,
               {candidate_owner} AS candidate_owner_id
        FROM public.document_version source
        JOIN public.documents sd ON sd.id = source.document_id
        JOIN public.document_version candidate
          ON candidate.checksum = source.checksum
         AND candidate.document_id <> source.document_id
        JOIN public.documents cd ON cd.id = candidate.document_id
        WHERE sd.is_deleted = false
          AND cd.is_deleted = false
          AND source.status = 'indexed'
          AND source.checksum IS NOT NULL
          AND btrim(source.checksum) <> ''
    """)


def upgrade() -> None:
    _replace_views("d.created_by_id", "sd.created_by_id", "cd.created_by_id")


def downgrade() -> None:
    # PostgreSQL cannot drop a view column in place. NULL matches no user, so access by
    # ownership is denied. The earlier revisions drop the views themselves.
    _replace_views("NULL::integer", "NULL::integer", "NULL::integer")
