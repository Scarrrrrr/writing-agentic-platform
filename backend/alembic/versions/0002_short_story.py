"""short_story support

Revision ID: 0002_short_story
Revises: 0001_initial
Create Date: 2026-06-24
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import UUID, JSONB

# revision identifiers, used by Alembic.
revision: str = "0002_short_story"
down_revision: Union[str, None] = "0001_initial"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Distinguish long novels from one-shot short stories.
    op.add_column(
        "novels",
        sa.Column("work_type", sa.String(50), nullable=False, server_default="long"),
    )

    # One-shot short-story blueprint + body (one-to-one with novels).
    op.create_table(
        "short_story_designs",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "novel_id",
            UUID(as_uuid=True),
            sa.ForeignKey("novels.id", ondelete="CASCADE"),
            nullable=False,
            unique=True,
            index=True,
        ),
        # design blueprint
        sa.Column("logline", sa.Text),
        sa.Column("theme", sa.Text),
        sa.Column("tone", sa.String(200)),
        sa.Column("central_conflict", sa.Text),
        sa.Column("protagonist", sa.Text),
        sa.Column("setting", sa.Text),
        sa.Column("structure", JSONB),
        sa.Column("ending", sa.Text),
        sa.Column("target_word_count", sa.Integer),
        # generated body
        sa.Column("content", sa.Text),
        sa.Column("word_count", sa.Integer, nullable=False, server_default="0"),
        sa.Column("status", sa.String(50), nullable=False, server_default="designing"),
        sa.Column("critique", JSONB),
        sa.Column("metadata", JSONB, nullable=False, server_default="{}"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )


def downgrade() -> None:
    op.drop_table("short_story_designs")
    op.drop_column("novels", "work_type")
