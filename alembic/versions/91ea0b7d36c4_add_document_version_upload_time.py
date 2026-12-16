"""Record the upload time for new document versions."""

import sqlalchemy as sa
from alembic import op


revision = "91ea0b7d36c4"
down_revision = "4ef432cf12ad"
branch_labels = None
depends_on = None


def upgrade() -> None:
    timestamp = sa.DateTime(timezone=True)
    # Leave existing versions undated. Applying a default during ADD COLUMN
    # would make every historical version appear to have just been uploaded.
    op.add_column("document_version", sa.Column("uploaded_at", timestamp))
    op.alter_column(
        "document_version", "uploaded_at", existing_type=timestamp,
        server_default=sa.func.now(),
    )


def downgrade() -> None:
    op.drop_column("document_version", "uploaded_at")
