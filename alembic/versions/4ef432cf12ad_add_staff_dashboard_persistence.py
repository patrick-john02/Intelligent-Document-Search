"""Add staff bookmarks and support version-level chat citations."""

import sqlalchemy as sa
from alembic import op


revision = "4ef432cf12ad"
down_revision = "c3f1a9d2b7e4"
branch_labels = None
depends_on = None

CITATIONS = "chat_messages_sources"
CHUNK_FK = "chat_messages_sources_chunk_id_fkey"
MESSAGE_INDEX = "ix_chat_messages_sources_message_id"


def upgrade() -> None:
    op.create_table(
        "document_bookmark",
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("document_id", sa.Integer(), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["document_id"], ["documents.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("user_id", "document_id"),
    )
    op.create_index(
        "ix_document_bookmark_document_id", "document_bookmark", ["document_id"]
    )

    op.drop_constraint(CHUNK_FK, CITATIONS, type_="foreignkey")
    op.alter_column(CITATIONS, "chunk_id", existing_type=sa.Integer(), nullable=True)
    op.alter_column(CITATIONS, "page_number", existing_type=sa.Integer(), nullable=True)
    op.alter_column(CITATIONS, "relevance_score", existing_type=sa.Float(), nullable=True)
    op.create_foreign_key(
        CHUNK_FK, CITATIONS, "document_chunks", ["chunk_id"], ["id"], ondelete="SET NULL"
    )
    op.create_index(MESSAGE_INDEX, CITATIONS, ["message_id"])


def downgrade() -> None:
    # Restoring NOT NULL requires reconciling any citations with missing fields.
    op.alter_column(CITATIONS, "chunk_id", existing_type=sa.Integer(), nullable=False)
    op.alter_column(CITATIONS, "page_number", existing_type=sa.Integer(), nullable=False)
    op.alter_column(CITATIONS, "relevance_score", existing_type=sa.Float(), nullable=False)
    op.drop_index(MESSAGE_INDEX, table_name=CITATIONS)
    op.drop_constraint(CHUNK_FK, CITATIONS, type_="foreignkey")
    op.create_foreign_key(CHUNK_FK, CITATIONS, "document_chunks", ["chunk_id"], ["id"])
    op.drop_index("ix_document_bookmark_document_id", table_name="document_bookmark")
    op.drop_table("document_bookmark")
