"""global_style

Move style samples and profiles from novel scope to account (user) scope.

Revision ID: 0005_global_style
Revises: 0004_import_tasks
Create Date: 2026-07-21
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import UUID, JSONB

# revision identifiers, used by Alembic.
revision: str = "0005_global_style"
down_revision: Union[str, None] = "0004_import_tasks"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # === style_samples: novel_id -> user_id (backfill from owning novel) ===
    op.add_column(
        "style_samples",
        sa.Column("user_id", UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE")),
    )
    op.execute(
        "UPDATE style_samples s SET user_id = n.user_id FROM novels n WHERE s.novel_id = n.id"
    )
    # Drop any samples whose novel is already gone (orphans) so NOT NULL can apply.
    op.execute("DELETE FROM style_samples WHERE user_id IS NULL")
    op.alter_column("style_samples", "user_id", nullable=False)
    op.create_index("ix_style_samples_user_id", "style_samples", ["user_id"])
    op.drop_column("style_samples", "novel_id")

    # === style_profiles: rebuild at user scope ===
    # A profile was unique per novel; at user scope multiple novels' profiles
    # would collide, so we rebuild the table and re-seed one profile per user
    # with an accurate sample_count. Fingerprints are regenerated on re-analyze.
    op.drop_table("style_profiles")
    op.create_table(
        "style_profiles",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        sa.Column("user_id", UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, unique=True),
        sa.Column("analysis_status", sa.String(50), nullable=False, server_default="pending"),
        sa.Column("style_fingerprint", JSONB),
        sa.Column("few_shot_examples", JSONB, nullable=False, server_default="[]"),
        sa.Column("sample_count", sa.Integer, nullable=False, server_default="0"),
        sa.Column("analysis_metadata", JSONB, nullable=False, server_default="{}"),
        sa.Column("error_message", sa.Text),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_check_constraint(
        "ck_style_profiles_status", "style_profiles", "analysis_status IN ('pending','processing','completed','failed')"
    )
    # Seed a pending profile per user that has samples, with the real count.
    op.execute(
        """
        INSERT INTO style_profiles (id, user_id, analysis_status, sample_count)
        SELECT gen_random_uuid(), user_id, 'pending', COUNT(*)
        FROM style_samples
        GROUP BY user_id
        """
    )


def downgrade() -> None:
    # === style_profiles: back to novel scope (rebuilt empty) ===
    op.drop_table("style_profiles")
    op.create_table(
        "style_profiles",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        sa.Column("novel_id", UUID(as_uuid=True), sa.ForeignKey("novels.id", ondelete="CASCADE"), nullable=False, unique=True),
        sa.Column("analysis_status", sa.String(50), nullable=False, server_default="pending"),
        sa.Column("style_fingerprint", JSONB),
        sa.Column("few_shot_examples", JSONB, nullable=False, server_default="[]"),
        sa.Column("sample_count", sa.Integer, nullable=False, server_default="0"),
        sa.Column("analysis_metadata", JSONB, nullable=False, server_default="{}"),
        sa.Column("error_message", sa.Text),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_check_constraint(
        "ck_style_profiles_status", "style_profiles", "analysis_status IN ('pending','processing','completed','failed')"
    )

    # === style_samples: user_id -> novel_id (cannot recover original novel) ===
    op.add_column(
        "style_samples",
        sa.Column("novel_id", UUID(as_uuid=True), sa.ForeignKey("novels.id", ondelete="CASCADE")),
    )
    # Best-effort: attach each sample to any one novel owned by the user.
    op.execute(
        """
        UPDATE style_samples s
        SET novel_id = (
            SELECT n.id FROM novels n WHERE n.user_id = s.user_id ORDER BY n.created_at LIMIT 1
        )
        """
    )
    op.execute("DELETE FROM style_samples WHERE novel_id IS NULL")
    op.alter_column("style_samples", "novel_id", nullable=False)
    op.create_index("ix_style_samples_novel_id", "style_samples", ["novel_id"])
    op.drop_index("ix_style_samples_user_id", table_name="style_samples")
    op.drop_column("style_samples", "user_id")
