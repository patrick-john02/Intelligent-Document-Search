"""Enforce unique saved search names per user."""

from alembic import op


revision = "f35b8df6bd19"
down_revision = "62c472ab7d8e"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("LOCK TABLE saved_search IN SHARE ROW EXCLUSIVE MODE")
    op.execute("""
        DO $$
        DECLARE
            duplicate record;
            candidate text;
            suffix text;
            attempt integer;
        BEGIN
            FOR duplicate IN
                SELECT id, user_id, name
                FROM (
                    SELECT id, user_id, name,
                           row_number() OVER (PARTITION BY user_id, name ORDER BY id) AS position
                    FROM saved_search
                ) AS ranked
                WHERE position > 1
                ORDER BY id
            LOOP
                attempt := 0;
                LOOP
                    suffix := CASE WHEN attempt = 0 THEN format(' (%s)', duplicate.id)
                                   ELSE format(' (%s-%s)', duplicate.id, attempt) END;
                    candidate := left(duplicate.name, 100 - char_length(suffix)) || suffix;
                    EXIT WHEN NOT EXISTS (
                        SELECT 1 FROM saved_search
                        WHERE user_id = duplicate.user_id AND name = candidate
                    );
                    attempt := attempt + 1;
                END LOOP;
                UPDATE saved_search SET name = candidate WHERE id = duplicate.id;
            END LOOP;
        END $$;
    """)
    op.create_unique_constraint("uq_saved_search_user_name", "saved_search", ["user_id", "name"])


def downgrade() -> None:
    op.drop_constraint("uq_saved_search_user_name", "saved_search", type_="unique")
