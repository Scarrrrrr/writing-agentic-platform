import enum
import uuid
from typing import TYPE_CHECKING

from sqlalchemy import Boolean, Enum, ForeignKey, String, Text
from sqlalchemy.dialects.postgresql import ARRAY, JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TimestampMixin, UUIDMixin

if TYPE_CHECKING:
    from app.models.novel import Novel


class WorldSettingCategory(str, enum.Enum):
    geography = "geography"
    history = "history"
    politics = "politics"
    magic_system = "magic_system"
    technology = "technology"
    culture = "culture"
    economy = "economy"
    other = "other"


class WorldSetting(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "world_settings"

    novel_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("novels.id", ondelete="CASCADE"), nullable=False, index=True)
    category: Mapped[WorldSettingCategory] = mapped_column(Enum(WorldSettingCategory, name="world_setting_category"), default=WorldSettingCategory.other, nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    tags: Mapped[list[str]] = mapped_column(ARRAY(String), default=list, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    metadata_: Mapped[dict] = mapped_column("metadata", JSONB, default=dict, nullable=False)

    novel: Mapped["Novel"] = relationship("Novel", back_populates="world_settings")
