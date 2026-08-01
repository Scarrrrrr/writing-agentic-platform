"""store novel and chapter on every chapter version

Revision ID: 0008_chapter_version_novel
Revises: 0007_short_story_versions
Create Date: 2026-08-01
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import UUID

revision: str = "0008_chapter_version_novel"
down_revision: Union[str, None] = "0007_short_story_versions"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "chapter_versions",
        sa.Column("novel_id", UUID(as_uuid=True), nullable=True),
    )
    op.execute(
        """
        UPDATE chapter_versions AS version
        SET novel_id = chapter.novel_id
        FROM chapters AS chapter
        WHERE chapter.id = version.chapter_id
        """
    )
    op.alter_column("chapter_versions", "novel_id", nullable=False)
    op.create_foreign_key(
        "fk_chapter_versions_novel_id",
        "chapter_versions",
        "novels",
        ["novel_id"],
        ["id"],
        ondelete="CASCADE",
    )
    op.create_index(
        "ix_chapter_versions_novel_id",
        "chapter_versions",
        ["novel_id"],
    )

    # Preserve any legacy chapter body that predates version snapshots.
    op.execute(
        """
        INSERT INTO chapter_versions
            (id, novel_id, chapter_id, version, content, word_count,
             generation_source, created_at)
        SELECT
            md5(chapter.id::text || '-chapter-v1')::uuid,
            chapter.novel_id,
            chapter.id,
            1,
            chapter.content,
            chapter.word_count,
            'human_edit',
            now()
        FROM chapters AS chapter
        WHERE chapter.content IS NOT NULL
          AND chapter.content <> ''
          AND chapter.current_version = 0
        """
    )
    op.execute(
        """
        UPDATE chapters
        SET current_version = 1
        WHERE content IS NOT NULL
          AND content <> ''
          AND current_version = 0
        """
    )


def downgrade() -> None:
    op.drop_index("ix_chapter_versions_novel_id", table_name="chapter_versions")
    op.drop_constraint(
        "fk_chapter_versions_novel_id",
        "chapter_versions",
        type_="foreignkey",
    )
    op.drop_column("chapter_versions", "novel_id")
