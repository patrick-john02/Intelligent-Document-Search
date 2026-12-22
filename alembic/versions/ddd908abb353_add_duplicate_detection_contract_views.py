"""add duplicate detection contract views

Revision ID: ddd908abb353
Revises: b10df167c531
Create Date: 2026-12-22 11:05:08.568688

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'ddd908abb353'
down_revision: Union[str, Sequence[str], None] = 'b10df167c531'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


# def upgrade() -> None:
#     """Upgrade schema."""
#     pass


def upgrade() -> None:
    op.execute("""
        CREATE VIEW mcp_contract.v1_duplicate_inputs AS
        SELECT
            v.document_id,
            v.document_version_id,
            v.title,
            v.file_name,
            v.clearance_level,
            v.is_current,
            (
                dv.checksum IS NOT NULL
                AND btrim(dv.checksum) <> ''
            ) AS has_checksum,
            e.full_text
        FROM mcp_contract.v1_document_versions v
        JOIN public.document_version dv
            ON dv.id = v.document_version_id
        LEFT JOIN public.document_extractions e
            ON e.document_version_id = v.document_version_id
    """)

    op.execute("""
        CREATE VIEW mcp_contract.v1_exact_duplicate_pairs AS
        SELECT
            source.id AS source_version_id,
            source.document_id AS source_document_id,
            lower(sd.clearance_level::text)
                AS source_clearance,

            candidate.id AS candidate_version_id,
            candidate.document_id AS candidate_document_id,
            candidate.file_name,
            cd.title,
            lower(cd.clearance_level::text)
                AS candidate_clearance

        FROM public.document_version source

        JOIN public.documents sd
            ON sd.id = source.document_id

        JOIN public.document_version candidate
            ON candidate.checksum = source.checksum
            AND candidate.document_id <> source.document_id

        JOIN public.documents cd
            ON cd.id = candidate.document_id

        WHERE sd.is_deleted = false
          AND cd.is_deleted = false
          AND source.status = 'indexed'
          AND source.checksum IS NOT NULL
          AND btrim(source.checksum) <> ''
    """)

    op.execute("""
        REVOKE ALL ON
            mcp_contract.v1_duplicate_inputs,
            mcp_contract.v1_exact_duplicate_pairs
        FROM PUBLIC
    """)


def downgrade() -> None:
    op.execute("""
        DROP VIEW mcp_contract.v1_exact_duplicate_pairs
    """)

    op.execute("""
        DROP VIEW mcp_contract.v1_duplicate_inputs
    """)


def downgrade() -> None:
    """Downgrade schema."""
    pass
