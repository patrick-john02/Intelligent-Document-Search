"""Add document audit, deletion attribution, and physical custody storage."""

from alembic import op
import sqlalchemy as sa


revision = "fc21c6d7e4a9"
down_revision = "c7d41e8a2f90"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("documents", sa.Column("deleted_at", sa.DateTime(timezone=True)))
    op.add_column("documents", sa.Column("deleted_by_id", sa.Integer()))
    op.create_foreign_key("fk_documents_deleted_by", "documents", "users", ["deleted_by_id"], ["id"])
    op.add_column("documents", sa.Column("physical_barcode", sa.String(100)))
    op.create_unique_constraint("uq_documents_physical_barcode", "documents", ["physical_barcode"])

    for name in ("query_text", "ip_address", "user_agent"):
        op.alter_column("document_audit_logs", name, nullable=True)
    op.alter_column(
        "document_audit_logs", "created_at", type_=sa.DateTime(timezone=True),
        postgresql_using="created_at AT TIME ZONE 'Asia/Manila'",
    )
    op.add_column("document_audit_logs", sa.Column("document_version_id", sa.Integer()))
    op.create_foreign_key(
        "fk_audit_document_version", "document_audit_logs", "document_version", ["document_version_id"], ["id"],
    )
    op.add_column("document_audit_logs", sa.Column("clearance_level", sa.String(32)))
    op.add_column("document_audit_logs", sa.Column("details", sa.JSON()))
    op.create_index("ix_document_audit_time", "document_audit_logs", [sa.text("created_at DESC"), sa.text("id DESC")])
    op.create_index("ix_document_audit_document_time", "document_audit_logs", ["document_id", sa.text("created_at DESC")])
    op.create_index("ix_document_audit_user_time", "document_audit_logs", ["user_id", sa.text("created_at DESC")])
    op.create_index("ix_document_audit_action_access", "document_audit_logs", ["actions", "access_granted"])
    op.execute("""
        CREATE FUNCTION reject_document_audit_mutation() RETURNS trigger
        LANGUAGE plpgsql AS $$
        BEGIN
            RAISE EXCEPTION 'Document audit events are append-only' USING ERRCODE = '55000';
        END;
        $$;
    """)
    op.execute("""
        CREATE TRIGGER document_audit_append_only
        BEFORE UPDATE OR DELETE OR TRUNCATE ON document_audit_logs
        FOR EACH STATEMENT EXECUTE FUNCTION reject_document_audit_mutation()
    """)

    op.create_table(
        "document_custody_logs",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("document_id", sa.Integer(), sa.ForeignKey("documents.id"), nullable=False),
        sa.Column("holder_name", sa.String(255), nullable=False),
        sa.Column("holder_office", sa.String(255)),
        sa.Column("checked_out_by_id", sa.Integer(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("checked_out_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("due_at", sa.DateTime(timezone=True)),
        sa.Column("returned_by_id", sa.Integer(), sa.ForeignKey("users.id")),
        sa.Column("returned_at", sa.DateTime(timezone=True)),
        sa.Column("notes", sa.Text()),
    )
    op.create_index("ix_custody_document_history", "document_custody_logs", ["document_id", sa.text("id DESC")])
    op.create_index(
        "uq_custody_active_document", "document_custody_logs", ["document_id"], unique=True,
        postgresql_where=sa.text("returned_at IS NULL"),
    )


def downgrade() -> None:
    # Preserve custody and audit records until they have been exported and archived.
    op.execute("""
        DO $$
        BEGIN
            IF EXISTS (SELECT 1 FROM document_custody_logs)
               OR EXISTS (SELECT 1 FROM document_audit_logs WHERE document_version_id IS NOT NULL
                           OR details IS NOT NULL OR clearance_level IS NOT NULL)
               OR EXISTS (SELECT 1 FROM documents WHERE deleted_at IS NOT NULL
                           OR deleted_by_id IS NOT NULL OR physical_barcode IS NOT NULL) THEN
                RAISE EXCEPTION 'Archive audit, custody, barcode and deletion data before downgrading';
            END IF;
        END $$;
    """)
    op.execute("DROP TRIGGER document_audit_append_only ON document_audit_logs")
    op.execute("DROP FUNCTION reject_document_audit_mutation()")
    op.drop_table("document_custody_logs")
    for index in (
        "ix_document_audit_action_access", "ix_document_audit_user_time",
        "ix_document_audit_document_time", "ix_document_audit_time",
    ):
        op.drop_index(index, table_name="document_audit_logs")
    op.drop_constraint("fk_audit_document_version", "document_audit_logs", type_="foreignkey")
    for name in ("details", "clearance_level", "document_version_id"):
        op.drop_column("document_audit_logs", name)
    op.alter_column(
        "document_audit_logs", "created_at", type_=sa.DateTime(),
        postgresql_using="created_at AT TIME ZONE 'Asia/Manila'",
    )
    audit = sa.table(
        "document_audit_logs", sa.column("query_text", sa.Text()), sa.column("ip_address", sa.String()),
        sa.column("user_agent", sa.String()),
    )
    for column in audit.c:
        op.execute(audit.update().where(column.is_(None)).values({column.key: ""}))
        op.alter_column("document_audit_logs", column.key, nullable=False)
    op.drop_constraint("uq_documents_physical_barcode", "documents", type_="unique")
    op.drop_constraint("fk_documents_deleted_by", "documents", type_="foreignkey")
    for name in ("physical_barcode", "deleted_by_id", "deleted_at"):
        op.drop_column("documents", name)
