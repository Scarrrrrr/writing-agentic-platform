import enum
import uuid
from typing import TYPE_CHECKING

from sqlalchemy import Enum, ForeignKey, Integer, String, Text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TimestampMixin, UUIDMixin


class StyleSampleType(str, enum.Enum):
    narrative = "narrative"
    dialogue = "dialogue"
    description = "description"
    mixed = "mixed"


class AnalysisStatus(str, enum.Enum):
    pending = "pending"
    processing = "processing"
    completed = "completed"
    failed = "failed"


class StyleSample(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "style_samples"

    novel_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("novels.id", ondelete="CASCADE"), nullable=False, index=True)
    title: Mapped[str | None] = mapped_column(String(200))
    content: Mapped[str] = mapped_column(Text, nullable=False)
    sample_type: Mapped[StyleSampleType] = mapped_column(Enum(StyleSampleType, name="style_sample_type"), default=StyleSampleType.mixed, nullable=False)
    word_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    embedding_status: Mapped[AnalysisStatus] = mapped_column(Enum(AnalysisStatus, name="analysis_status"), default=AnalysisStatus.pending, nullable=False)
    file_name: Mapped[str | None] = mapped_column(String(255))


class StyleProfile(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "style_profiles"

    novel_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("novels.id", ondelete="CASCADE"), nullable=False, unique=True)
    analysis_status: Mapped[AnalysisStatus] = mapped_column(Enum(AnalysisStatus, name="analysis_status", create_type=False), default=AnalysisStatus.pending, nullable=False)
    style_fingerprint: Mapped[dict | None] = mapped_column(JSONB)
    few_shot_examples: Mapped[dict] = mapped_column(JSONB, default=list, nullable=False)
    sample_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    analysis_metadata: Mapped[dict] = mapped_column(JSONB, default=dict, nullable=False)
    error_message: Mapped[str | None] = mapped_column(Text)
