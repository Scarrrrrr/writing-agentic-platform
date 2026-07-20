import enum
import uuid
from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TimestampMixin, UUIDMixin

if TYPE_CHECKING:
    from app.models.user import User
    from app.models.chapter import Chapter
    from app.models.outline import Outline
    from app.models.character import Character
    from app.models.world_setting import WorldSetting
    from app.models.short_story import ShortStoryDesign


class WorkType(str, enum.Enum):
    """Distinguishes long serialized novels from one-shot short stories."""

    long = "long"
    short = "short"


class NovelGenre(str, enum.Enum):
    fantasy = "fantasy"
    sci_fi = "sci_fi"
    romance = "romance"
    mystery = "mystery"
    horror = "horror"
    historical = "historical"
    urban = "urban"
    wuxia = "wuxia"
    xianxia = "xianxia"
    other = "other"


class NovelStatus(str, enum.Enum):
    drafting = "drafting"
    in_progress = "in_progress"
    completed = "completed"
    archived = "archived"


class Novel(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "novels"

    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    work_type: Mapped[WorkType] = mapped_column(String(50), default=WorkType.long, nullable=False)
    genre: Mapped[NovelGenre] = mapped_column(String(50), default=NovelGenre.other, nullable=False)
    target_word_count: Mapped[int | None] = mapped_column(Integer)
    target_audience: Mapped[str | None] = mapped_column(String(200))
    description: Mapped[str | None] = mapped_column(Text)
    global_instructions: Mapped[str | None] = mapped_column(Text)
    style_profile: Mapped[dict | None] = mapped_column(JSONB)
    status: Mapped[NovelStatus] = mapped_column(String(50), default=NovelStatus.drafting, nullable=False)
    metadata_: Mapped[dict] = mapped_column("metadata", JSONB, default=dict, nullable=False)
    chapter_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    total_word_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True, index=True)

    user: Mapped["User"] = relationship("User", back_populates="novels")
    chapters: Mapped[list["Chapter"]] = relationship("Chapter", back_populates="novel", cascade="all, delete-orphan")
    outline: Mapped["Outline | None"] = relationship("Outline", back_populates="novel", uselist=False, cascade="all, delete-orphan")
    short_story_design: Mapped["ShortStoryDesign | None"] = relationship("ShortStoryDesign", back_populates="novel", uselist=False, cascade="all, delete-orphan")
    characters: Mapped[list["Character"]] = relationship("Character", back_populates="novel", cascade="all, delete-orphan")
    world_settings: Mapped[list["WorldSetting"]] = relationship("WorldSetting", back_populates="novel", cascade="all, delete-orphan")
