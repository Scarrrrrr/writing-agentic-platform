import enum
import uuid
from typing import TYPE_CHECKING

from sqlalchemy import ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TimestampMixin, UUIDMixin

if TYPE_CHECKING:
    from app.models.novel import Novel


class ChapterStatus(str, enum.Enum):
    draft = "draft"
    generating = "generating"
    reviewing = "reviewing"
    approved = "approved"
    published = "published"


class Chapter(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "chapters"

    novel_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("novels.id", ondelete="CASCADE"), nullable=False, index=True)
    chapter_number: Mapped[int] = mapped_column(Integer, nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    outline_content: Mapped[str | None] = mapped_column(Text)
    content: Mapped[str | None] = mapped_column(Text)
    status: Mapped[ChapterStatus] = mapped_column(String(50), default=ChapterStatus.draft, nullable=False)
    word_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    current_version: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    volume_id: Mapped[str | None] = mapped_column(String(100))
    metadata_: Mapped[dict] = mapped_column("metadata", JSONB, default=dict, nullable=False)

    novel: Mapped["Novel"] = relationship("Novel", back_populates="chapters")
    versions: Mapped[list["ChapterVersion"]] = relationship("ChapterVersion", back_populates="chapter", cascade="all, delete-orphan", order_by="ChapterVersion.version.desc()")
    annotations: Mapped[list["Annotation"]] = relationship("Annotation", back_populates="chapter", cascade="all, delete-orphan")

    __table_args__ = (
        UniqueConstraint("novel_id", "chapter_number", name="idx_chapters_unique_number"),
    )


class GenerationSource(str, enum.Enum):
    agent_initial = "agent_initial"
    agent_regenerate = "agent_regenerate"
    agent_revise = "agent_revise"
    agent_rewrite = "agent_rewrite"
    agent_continue = "agent_continue"
    human_edit = "human_edit"
    restored = "restored"


class ChapterVersion(UUIDMixin, Base):
    __tablename__ = "chapter_versions"

    novel_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("novels.id", ondelete="CASCADE"), nullable=False, index=True
    )
    chapter_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("chapters.id", ondelete="CASCADE"), nullable=False, index=True)
    version: Mapped[int] = mapped_column(Integer, nullable=False)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    word_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    generation_source: Mapped[GenerationSource | None] = mapped_column(String(50))
    task_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True))
    critique_score: Mapped[float | None] = mapped_column()
    critique_notes: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[None] = mapped_column(server_default=None, nullable=True)

    chapter: Mapped["Chapter"] = relationship("Chapter", back_populates="versions")

    __table_args__ = (
        UniqueConstraint("chapter_id", "version", name="idx_chapter_versions_unique"),
    )


class AnnotationType(str, enum.Enum):
    suggestion = "suggestion"
    issue = "issue"
    praise = "praise"
    note = "note"


class Annotation(UUIDMixin, Base):
    __tablename__ = "annotations"

    chapter_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("chapters.id", ondelete="CASCADE"), nullable=False, index=True)
    novel_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("novels.id", ondelete="CASCADE"), nullable=False)
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    version: Mapped[int] = mapped_column(Integer, nullable=False)
    text_start: Mapped[int] = mapped_column(Integer, nullable=False)
    text_end: Mapped[int] = mapped_column(Integer, nullable=False)
    selected_text: Mapped[str | None] = mapped_column(Text)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    annotation_type: Mapped[AnnotationType] = mapped_column(String(50), default=AnnotationType.note, nullable=False)
    is_resolved: Mapped[bool] = mapped_column(default=False, nullable=False)
    resolved_at: Mapped[None] = mapped_column(nullable=True)
    created_at: Mapped[None] = mapped_column(server_default=None, nullable=True)
    updated_at: Mapped[None] = mapped_column(server_default=None, nullable=True)

    chapter: Mapped["Chapter"] = relationship("Chapter", back_populates="annotations")
