"""Index messages by conversation and message ID."""

from alembic import op


revision = "9d5a4c70ef21"
down_revision = "62c472ab7d8e"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_index(
        "ix_chat_messages_conversation_id_id",
        "chat_messages",
        ["conversation_id", "id"],
    )


def downgrade() -> None:
    op.drop_index("ix_chat_messages_conversation_id_id", table_name="chat_messages")
