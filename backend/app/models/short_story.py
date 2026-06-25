import enum
import uuid
from typing import TYPE_CHECKING

from sqlalchemy import ForeignKey, Integer, String, Text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TimestampMixin, UUIDMixin

if TYPE_CHECKING:
    from app.models.novel import Novel


class ShortStoryStatus(str, enum.Enum):
    designing = "designing"
    generating = "generating"
    reviewing = "reviewing"
    approved = "approved"


class ShortStoryDesign(UUIDMixin, TimestampMixin, Base):
    """One-shot short-story blueprint + body.

    A short story has no chapters and no cross-chapter memory: the design
    blueprint and the generated body both live on this single row, linked
    one-to-one to a ``Novel`` whose ``work_type`` is ``short``.
    """

    __tablename__ = "short_story_designs"

    novel_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("novels.id", ondelete="CASCADE"), nullable=False, index=True, unique=True
    )

    # === Design blueprint ===
    logline: Mapped[str | None] = mapped_column(Text)            # 一句话故事
    theme: Mapped[str | None] = mapped_column(Text)              # 立意 / 主题
    tone: Mapped[str | None] = mapped_column(String(200))        # 情绪基调
    central_conflict: Mapped[str | None] = mapped_column(Text)   # 核心冲突
    protagonist: Mapped[str | None] = mapped_column(Text)        # 主角小传
    setting: Mapped[str | None] = mapped_column(Text)            # 背景设定
    structure: Mapped[dict | None] = mapped_column(JSONB)        # 起承转合 / 场景节拍列表
    ending: Mapped[str | None] = mapped_column(Text)             # 结局与反转
    target_word_count: Mapped[int | None] = mapped_column(Integer)

    # === Generated body ===
    content: Mapped[str | None] = mapped_column(Text)
    word_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    status: Mapped[ShortStoryStatus] = mapped_column(String(50), default=ShortStoryStatus.designing, nullable=False)
    critique: Mapped[dict | None] = mapped_column(JSONB)
    metadata_: Mapped[dict] = mapped_column("metadata", JSONB, default=dict, nullable=False)

    novel: Mapped["Novel"] = relationship("Novel", back_populates="short_story_design")
