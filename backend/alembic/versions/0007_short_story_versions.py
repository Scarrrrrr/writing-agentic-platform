"""short story version history

Revision ID: 0007_short_story_versions
Revises: 0006_usage_nullable_novel
Create Date: 2026-08-01
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB, UUID

revision: str = "0007_short_story_versions"
down_revision: Union[str, None] = "0006_usage_nullable_novel"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "short_story_designs",
        sa.Column("current_version", sa.Integer(), nullable=False, server_default="0"),
    )
    op.create_table(
        "short_story_versions",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "short_story_id",
            UUID(as_uuid=True),
            sa.ForeignKey("short_story_designs.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column("word_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("source", sa.String(50), nullable=False),
        sa.Column(
            "task_id",
            UUID(as_uuid=True),
            sa.ForeignKey("generation_tasks.id", ondelete="SET NULL"),
        ),
        sa.Column("critique", JSONB),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.UniqueConstraint(
            "short_story_id", "version", name="uq_short_story_versions_number"
        ),
    )
    op.create_index(
        "ix_short_story_versions_short_story_id",
        "short_story_versions",
        ["short_story_id"],
    )

    # Preserve existing short-story bodies as their first version.
    op.execute(
        """
        INSERT INTO short_story_versions
            (id, short_story_id, version, content, word_count, source, critique)
        SELECT
            md5(id::text || '-short-story-v1')::uuid,
            id, 1, content, word_count, 'migration', critique
        FROM short_story_designs
        WHERE content IS NOT NULL AND content <> ''
        """
    )
    op.execute(
        """
        UPDATE short_story_designs
        SET current_version = 1
        WHERE content IS NOT NULL AND content <> ''
        """
    )


def downgrade() -> None:
    op.drop_index(
        "ix_short_story_versions_short_story_id",
        table_name="short_story_versions",
    )
    op.drop_table("short_story_versions")
    op.drop_column("short_story_designs", "current_version")
