import enum
import uuid
from typing import TYPE_CHECKING

from sqlalchemy import Boolean, Enum, ForeignKey, String, Text
from sqlalchemy.dialects.postgresql import ARRAY, JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TimestampMixin, UUIDMixin

if TYPE_CHECKING:
    from app.models.novel import Novel


class CharacterRole(str, enum.Enum):
    protagonist = "protagonist"
    antagonist = "antagonist"
    supporting = "supporting"
    minor = "minor"


class Character(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "characters"

    novel_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("novels.id", ondelete="CASCADE"), nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    role: Mapped[CharacterRole] = mapped_column(Enum(CharacterRole, name="character_role"), default=CharacterRole.supporting, nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    appearance: Mapped[str | None] = mapped_column(Text)
    personality: Mapped[str | None] = mapped_column(Text)
    background: Mapped[str | None] = mapped_column(Text)
    relationships: Mapped[dict] = mapped_column(JSONB, default=list, nullable=False)
    tags: Mapped[list[str]] = mapped_column(ARRAY(String), default=list, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    metadata_: Mapped[dict] = mapped_column("metadata", JSONB, default=dict, nullable=False)

    novel: Mapped["Novel"] = relationship("Novel", back_populates="characters")
