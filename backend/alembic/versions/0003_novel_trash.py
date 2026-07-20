"""novel trash

Revision ID: 0003_novel_trash
Revises: 0002_short_story
Create Date: 2026-07-20
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision: str = "0003_novel_trash"
down_revision: Union[str, None] = "0002_short_story"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("novels", sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True))
    op.create_index("ix_novels_deleted_at", "novels", ["deleted_at"])


def downgrade() -> None:
    op.drop_index("ix_novels_deleted_at", table_name="novels")
    op.drop_column("novels", "deleted_at")
