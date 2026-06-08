import uuid
from typing import TYPE_CHECKING

from sqlalchemy import Boolean, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TimestampMixin, UUIDMixin

if TYPE_CHECKING:
    from app.models.novel import Novel


class Outline(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "outlines"

    novel_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("novels.id", ondelete="CASCADE"), nullable=False, index=True, unique=True)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    content: Mapped[str | None] = mapped_column(Text)
    structure: Mapped[dict | None] = mapped_column(JSONB)
    version: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    novel: Mapped["Novel"] = relationship("Novel", back_populates="outline")
    versions: Mapped[list["OutlineVersion"]] = relationship("OutlineVersion", back_populates="outline", cascade="all, delete-orphan")


class OutlineVersion(UUIDMixin, Base):
    __tablename__ = "outline_versions"

    outline_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("outlines.id", ondelete="CASCADE"), nullable=False, index=True)
    version: Mapped[int] = mapped_column(Integer, nullable=False)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    structure: Mapped[dict | None] = mapped_column(JSONB)
    change_note: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[None] = mapped_column(server_default=None, nullable=True)

    outline: Mapped["Outline"] = relationship("Outline", back_populates="versions")

    __table_args__ = (
        UniqueConstraint("outline_id", "version", name="idx_outline_versions_unique"),
    )
