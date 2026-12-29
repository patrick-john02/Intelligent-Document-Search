"""Persist the office profile and enforce case-insensitive category names."""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision = "36ac28dd7a01"
down_revision = "fc21c6d7e4a9"
branch_labels = None
depends_on = None


def upgrade() -> None:
    normalized_name = "lower(regexp_replace(name, '^[[:space:]]+|[[:space:]]+$', '', 'g'))"
    # Existing category IDs can be referenced by documents. Resolve collisions without silently merging records.
    op.execute(f"""
        DO $$
        BEGIN
            IF EXISTS (
                SELECT 1 FROM document_category GROUP BY {normalized_name} HAVING count(*) > 1
            ) THEN
                RAISE EXCEPTION 'Resolve duplicate category names before applying office settings migration';
            END IF;
        END;
        $$;
    """)
    # Older Alembic installs lack the public tier that the application already supports.
    # PostgreSQL requires committing a new enum label before using it in the profile default.
    with op.get_context().autocommit_block():
        op.execute("ALTER TYPE document_enum ADD VALUE IF NOT EXISTS 'public' BEFORE 'confidential'")

    op.create_index(
        "uq_document_category_normalized_name", "document_category", [sa.text(normalized_name)], unique=True,
    )
    settings = op.create_table(
        "office_settings",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=False),
        sa.Column("organization_name", sa.String(255), nullable=False, server_default=""),
        sa.Column("department_code", sa.String(64), nullable=False, server_default=""),
        sa.Column("system_brand_title", sa.String(120), nullable=False, server_default="Intelligent Document Search"),
        sa.Column(
            "default_intake_clearance", postgresql.ENUM(name="document_enum", create_type=False),
            nullable=False, server_default="public",
        ),
        sa.Column("date_format", sa.String(10), nullable=False, server_default="YYYY-MM-DD"),
        sa.Column("fiscal_year_start_month", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("updated_at", sa.DateTime(timezone=True)),
        sa.Column("updated_by_id", sa.Integer(), sa.ForeignKey("users.id")),
        sa.CheckConstraint("id = 1", name="ck_office_settings_singleton"),
        sa.CheckConstraint(
            "date_format IN ('YYYY-MM-DD', 'MM/DD/YYYY', 'DD/MM/YYYY')",
            name="ck_office_settings_date_format",
        ),
        sa.CheckConstraint("fiscal_year_start_month BETWEEN 1 AND 12", name="ck_office_settings_fiscal_month"),
    )
    op.bulk_insert(settings, [{"id": 1}])


def downgrade() -> None:
    # Keep the public label because the previous application already accepts public documents.
    op.drop_table("office_settings")
    op.drop_index("uq_document_category_normalized_name", table_name="document_category")
