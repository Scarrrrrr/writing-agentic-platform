"""usage_nullable_novel

Allow token usage to be recorded for account-level LLM flows (style analysis,
manuscript import) that are not tied to any novel.

Revision ID: 0006_usage_nullable_novel
Revises: 0005_global_style
Create Date: 2026-07-21
"""
from typing import Sequence, Union

from alembic import op
from sqlalchemy.dialects.postgresql import UUID

# revision identifiers, used by Alembic.
revision: str = "0006_usage_nullable_novel"
down_revision: Union[str, None] = "0005_global_style"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.alter_column("token_usage_logs", "novel_id", existing_type=UUID(as_uuid=True), nullable=True)


def downgrade() -> None:
    # Account-level rows have no novel to fall back to, so they cannot survive
    # a NOT NULL constraint.
    op.execute("DELETE FROM token_usage_logs WHERE novel_id IS NULL")
    op.alter_column("token_usage_logs", "novel_id", existing_type=UUID(as_uuid=True), nullable=False)
