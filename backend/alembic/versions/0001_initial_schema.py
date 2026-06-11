"""initial_schema

Revision ID: 0001_initial
Revises:
Create Date: 2026-06-08
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import UUID, JSONB, ARRAY
from pgvector.sqlalchemy import Vector

# revision identifiers, used by Alembic.
revision: str = "0001_initial"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

# Enum types defined as raw SQL to avoid SQLAlchemy Enum event conflicts
ENUM_DEFINITIONS = {
    "novel_genre": "('fantasy', 'sci_fi', 'romance', 'mystery', 'horror', 'historical', 'urban', 'wuxia', 'xianxia', 'other')",
    "novel_status": "('drafting', 'in_progress', 'completed', 'archived')",
    "character_role": "('protagonist', 'antagonist', 'supporting', 'minor')",
    "world_setting_category": "('geography', 'history', 'politics', 'magic_system', 'technology', 'culture', 'economy', 'other')",
    "chapter_status": "('draft', 'generating', 'reviewing', 'approved', 'published')",
    "generation_source": "('agent_initial', 'agent_revise', 'agent_rewrite', 'agent_continue', 'human_edit')",
    "annotation_type": "('suggestion', 'issue', 'praise', 'note')",
    "style_sample_type": "('narrative', 'dialogue', 'description', 'mixed')",
    "analysis_status": "('pending', 'processing', 'completed', 'failed')",
    "task_status": "('pending', 'running', 'interrupted', 'completed', 'failed', 'cancelled')",
    "embedding_source_type": "('character', 'world_setting', 'style_sample', 'chapter_summary', 'outline', 'custom')",
}


def upgrade() -> None:
    # Enable pgvector extension
    op.execute("CREATE EXTENSION IF NOT EXISTS vector")

    # === Tables ===

    # users
    op.create_table(
        "users",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        sa.Column("email", sa.String(255), unique=True, nullable=False, index=True),
        sa.Column("username", sa.String(100), unique=True, nullable=False, index=True),
        sa.Column("password_hash", sa.String(255), nullable=False),
        sa.Column("display_name", sa.String(100)),
        sa.Column("avatar_url", sa.Text),
        sa.Column("is_active", sa.Boolean, nullable=False, server_default="true"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )

    # novels
    op.create_table(
        "novels",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        sa.Column("user_id", UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True),
        sa.Column("title", sa.String(200), nullable=False),
        sa.Column("genre", sa.String(50), nullable=False, server_default="other"),
        sa.Column("target_word_count", sa.Integer),
        sa.Column("target_audience", sa.String(200)),
        sa.Column("description", sa.Text),
        sa.Column("global_instructions", sa.Text),
        sa.Column("style_profile", JSONB),
        sa.Column("status", sa.String(50), nullable=False, server_default="drafting"),
        sa.Column("metadata", JSONB, nullable=False, server_default="{}"),
        sa.Column("chapter_count", sa.Integer, nullable=False, server_default="0"),
        sa.Column("total_word_count", sa.Integer, nullable=False, server_default="0"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )

    # characters
    op.create_table(
        "characters",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        sa.Column("novel_id", UUID(as_uuid=True), sa.ForeignKey("novels.id", ondelete="CASCADE"), nullable=False, index=True),
        sa.Column("name", sa.String(100), nullable=False),
        sa.Column("role", sa.String(50), nullable=False, server_default="supporting"),
        sa.Column("description", sa.Text, nullable=False),
        sa.Column("appearance", sa.Text),
        sa.Column("personality", sa.Text),
        sa.Column("background", sa.Text),
        sa.Column("relationships", JSONB, nullable=False, server_default="[]"),
        sa.Column("tags", ARRAY(sa.String), nullable=False, server_default="{}"),
        sa.Column("is_active", sa.Boolean, nullable=False, server_default="true"),
        sa.Column("metadata", JSONB, nullable=False, server_default="{}"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )

    # world_settings
    op.create_table(
        "world_settings",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        sa.Column("novel_id", UUID(as_uuid=True), sa.ForeignKey("novels.id", ondelete="CASCADE"), nullable=False, index=True),
        sa.Column("category", sa.String(50), nullable=False, server_default="other"),
        sa.Column("title", sa.String(200), nullable=False),
        sa.Column("content", sa.Text, nullable=False),
        sa.Column("tags", ARRAY(sa.String), nullable=False, server_default="{}"),
        sa.Column("is_active", sa.Boolean, nullable=False, server_default="true"),
        sa.Column("metadata", JSONB, nullable=False, server_default="{}"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )

    # outlines
    op.create_table(
        "outlines",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        sa.Column("novel_id", UUID(as_uuid=True), sa.ForeignKey("novels.id", ondelete="CASCADE"), nullable=False, unique=True, index=True),
        sa.Column("title", sa.String(200), nullable=False),
        sa.Column("content", sa.Text),
        sa.Column("structure", JSONB),
        sa.Column("version", sa.Integer, nullable=False, server_default="1"),
        sa.Column("is_active", sa.Boolean, nullable=False, server_default="true"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )

    # outline_versions
    op.create_table(
        "outline_versions",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        sa.Column("outline_id", UUID(as_uuid=True), sa.ForeignKey("outlines.id", ondelete="CASCADE"), nullable=False, index=True),
        sa.Column("version", sa.Integer, nullable=False),
        sa.Column("content", sa.Text, nullable=False),
        sa.Column("structure", JSONB),
        sa.Column("change_note", sa.Text),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=True),
        sa.UniqueConstraint("outline_id", "version", name="idx_outline_versions_unique"),
    )

    # chapters
    op.create_table(
        "chapters",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        sa.Column("novel_id", UUID(as_uuid=True), sa.ForeignKey("novels.id", ondelete="CASCADE"), nullable=False, index=True),
        sa.Column("chapter_number", sa.Integer, nullable=False),
        sa.Column("title", sa.String(200), nullable=False),
        sa.Column("outline_content", sa.Text),
        sa.Column("content", sa.Text),
        sa.Column("status", sa.String(50), nullable=False, server_default="draft"),
        sa.Column("word_count", sa.Integer, nullable=False, server_default="0"),
        sa.Column("current_version", sa.Integer, nullable=False, server_default="0"),
        sa.Column("volume_id", sa.String(100)),
        sa.Column("metadata", JSONB, nullable=False, server_default="{}"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.UniqueConstraint("novel_id", "chapter_number", name="idx_chapters_unique_number"),
    )

    # chapter_versions
    op.create_table(
        "chapter_versions",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        sa.Column("chapter_id", UUID(as_uuid=True), sa.ForeignKey("chapters.id", ondelete="CASCADE"), nullable=False, index=True),
        sa.Column("version", sa.Integer, nullable=False),
        sa.Column("content", sa.Text, nullable=False),
        sa.Column("word_count", sa.Integer, nullable=False, server_default="0"),
        sa.Column("generation_source", sa.String(50)),
        sa.Column("task_id", UUID(as_uuid=True)),
        sa.Column("critique_score", sa.Float),
        sa.Column("critique_notes", sa.Text),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=True),
        sa.UniqueConstraint("chapter_id", "version", name="idx_chapter_versions_unique"),
    )

    # annotations
    op.create_table(
        "annotations",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        sa.Column("chapter_id", UUID(as_uuid=True), sa.ForeignKey("chapters.id", ondelete="CASCADE"), nullable=False, index=True),
        sa.Column("novel_id", UUID(as_uuid=True), sa.ForeignKey("novels.id", ondelete="CASCADE"), nullable=False),
        sa.Column("user_id", UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("version", sa.Integer, nullable=False),
        sa.Column("text_start", sa.Integer, nullable=False),
        sa.Column("text_end", sa.Integer, nullable=False),
        sa.Column("selected_text", sa.Text),
        sa.Column("content", sa.Text, nullable=False),
        sa.Column("annotation_type", sa.String(50), nullable=False, server_default="note"),
        sa.Column("is_resolved", sa.Boolean, nullable=False, server_default="false"),
        sa.Column("resolved_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=True),
    )

    # style_samples
    op.create_table(
        "style_samples",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        sa.Column("novel_id", UUID(as_uuid=True), sa.ForeignKey("novels.id", ondelete="CASCADE"), nullable=False, index=True),
        sa.Column("title", sa.String(200)),
        sa.Column("content", sa.Text, nullable=False),
        sa.Column("sample_type", sa.String(50), nullable=False, server_default="mixed"),
        sa.Column("word_count", sa.Integer, nullable=False, server_default="0"),
        sa.Column("embedding_status", sa.String(50), nullable=False, server_default="pending"),
        sa.Column("file_name", sa.String(255)),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )

    # style_profiles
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

    # knowledge_embeddings
    op.create_table(
        "knowledge_embeddings",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        sa.Column("novel_id", UUID(as_uuid=True), sa.ForeignKey("novels.id", ondelete="CASCADE"), nullable=False, index=True),
        sa.Column("source_type", sa.String(50), nullable=False),
        sa.Column("source_id", UUID(as_uuid=True)),
        sa.Column("chunk_text", sa.Text, nullable=False),
        sa.Column("embedding", Vector(1536)),
        sa.Column("chunk_index", sa.Integer, nullable=False, server_default="0"),
        sa.Column("metadata", JSONB, nullable=False, server_default="{}"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )

    # generation_tasks
    op.create_table(
        "generation_tasks",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        sa.Column("novel_id", UUID(as_uuid=True), sa.ForeignKey("novels.id", ondelete="CASCADE"), nullable=False, index=True),
        sa.Column("chapter_id", UUID(as_uuid=True), sa.ForeignKey("chapters.id", ondelete="SET NULL")),
        sa.Column("thread_id", sa.String(255)),
        sa.Column("task_type", sa.String(50), nullable=False),
        sa.Column("status", sa.String(50), nullable=False, server_default="pending"),
        sa.Column("current_node", sa.String(100)),
        sa.Column("nodes_completed", ARRAY(sa.String), nullable=False, server_default="{}"),
        sa.Column("nodes_remaining", ARRAY(sa.String), nullable=False, server_default="{}"),
        sa.Column("interrupt_info", JSONB),
        sa.Column("request_params", JSONB, nullable=False, server_default="{}"),
        sa.Column("result_data", JSONB),
        sa.Column("error_message", sa.Text),
        sa.Column("retryable", sa.Boolean, nullable=False, server_default="false"),
        sa.Column("model_used", sa.String(100)),
        sa.Column("completed_at", sa.DateTime(timezone=True)),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )

    # token_usage_logs
    op.create_table(
        "token_usage_logs",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        sa.Column("novel_id", UUID(as_uuid=True), sa.ForeignKey("novels.id", ondelete="CASCADE"), nullable=False, index=True),
        sa.Column("task_id", UUID(as_uuid=True), sa.ForeignKey("generation_tasks.id", ondelete="SET NULL")),
        sa.Column("chapter_id", UUID(as_uuid=True), sa.ForeignKey("chapters.id", ondelete="SET NULL")),
        sa.Column("node_name", sa.String(100)),
        sa.Column("model", sa.String(100), nullable=False),
        sa.Column("prompt_tokens", sa.Integer, nullable=False, server_default="0"),
        sa.Column("completion_tokens", sa.Integer, nullable=False, server_default="0"),
        sa.Column("total_tokens", sa.Integer, nullable=False, server_default="0"),
        sa.Column("cost_usd", sa.Float, nullable=False, server_default="0"),
        sa.Column("latency_ms", sa.Integer),
        sa.Column("request_metadata", JSONB, nullable=False, server_default="{}"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )

    # Add CHECK constraints for enum-like columns
    op.create_check_constraint("ck_novels_genre", "novels", "genre IN ('fantasy','sci_fi','romance','mystery','horror','historical','urban','wuxia','xianxia','other')")
    op.create_check_constraint("ck_novels_status", "novels", "status IN ('drafting','in_progress','completed','archived')")
    op.create_check_constraint("ck_characters_role", "characters", "role IN ('protagonist','antagonist','supporting','minor')")
    op.create_check_constraint("ck_world_settings_category", "world_settings", "category IN ('geography','history','politics','magic_system','technology','culture','economy','other')")
    op.create_check_constraint("ck_chapters_status", "chapters", "status IN ('draft','generating','reviewing','approved','published')")
    op.create_check_constraint("ck_chapter_versions_source", "chapter_versions", "generation_source IN ('agent_initial','agent_revise','agent_rewrite','agent_continue','human_edit')")
    op.create_check_constraint("ck_annotations_type", "annotations", "annotation_type IN ('suggestion','issue','praise','note')")
    op.create_check_constraint("ck_style_samples_type", "style_samples", "sample_type IN ('narrative','dialogue','description','mixed')")
    op.create_check_constraint("ck_style_samples_embedding", "style_samples", "embedding_status IN ('pending','processing','completed','failed')")
    op.create_check_constraint("ck_style_profiles_status", "style_profiles", "analysis_status IN ('pending','processing','completed','failed')")
    op.create_check_constraint("ck_knowledge_source", "knowledge_embeddings", "source_type IN ('character','world_setting','style_sample','chapter_summary','outline','custom')")
    op.create_check_constraint("ck_generation_tasks_status", "generation_tasks", "status IN ('pending','running','interrupted','completed','failed','cancelled')")


def downgrade() -> None:
    op.drop_table("token_usage_logs")
    op.drop_table("generation_tasks")
    op.drop_table("knowledge_embeddings")
    op.drop_table("style_profiles")
    op.drop_table("style_samples")
    op.drop_table("annotations")
    op.drop_table("chapter_versions")
    op.drop_table("chapters")
    op.drop_table("outline_versions")
    op.drop_table("outlines")
    op.drop_table("world_settings")
    op.drop_table("characters")
    op.drop_table("novels")
    op.drop_table("users")

    # Drop enum types
    for name in ENUM_DEFINITIONS:
        op.execute(f"DROP TYPE IF EXISTS {name}")

    # Drop pgvector extension
    op.execute("DROP EXTENSION IF EXISTS vector")
