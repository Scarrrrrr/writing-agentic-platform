"""manuscript import tasks

Revision ID: 0004_import_tasks
Revises: 0003_novel_trash
Create Date: 2026-07-20
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = "0004_import_tasks"
down_revision: Union[str, None] = "0003_novel_trash"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "manuscript_import_tasks",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("status", sa.String(length=50), nullable=False, server_default="running"),
        sa.Column("model", sa.String(length=100), nullable=True),
        sa.Column("source_content", sa.Text(), nullable=False),
        sa.Column("source_char_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("title", sa.String(length=200), nullable=True),
        sa.Column("result", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("error_message", sa.Text(), nullable=True),
        sa.Column("novel_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["novel_id"], ["novels.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_manuscript_import_tasks_user_id", "manuscript_import_tasks", ["user_id"])
    op.create_index("ix_manuscript_import_tasks_novel_id", "manuscript_import_tasks", ["novel_id"])


def downgrade() -> None:
    op.drop_index("ix_manuscript_import_tasks_novel_id", table_name="manuscript_import_tasks")
    op.drop_index("ix_manuscript_import_tasks_user_id", table_name="manuscript_import_tasks")
    op.drop_table("manuscript_import_tasks")
