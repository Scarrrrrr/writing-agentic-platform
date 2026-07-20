import uuid
from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TimestampMixin, UUIDMixin

if TYPE_CHECKING:  # pragma: no cover
    pass


class ManuscriptImportTask(UUIDMixin, TimestampMixin, Base):
    """A background job that analyzes an imported manuscript into project context.

    Unlike ``GenerationTask`` (which is scoped to a novel), an import task exists
    *before* any novel — it is owned by the user. Once the user confirms the
    analysis and creates a project, ``novel_id`` links back to it.

    Reuses the ``TaskStatus`` string values (pending/running/completed/failed)
    stored as a plain string so we don't couple to the generation enum.
    """

    __tablename__ = "manuscript_import_tasks"

    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    status: Mapped[str] = mapped_column(String(50), default="running", nullable=False)
    model: Mapped[str | None] = mapped_column(String(100))
    source_content: Mapped[str] = mapped_column(Text, nullable=False)
    source_char_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    title: Mapped[str | None] = mapped_column(String(200))
    result: Mapped[dict | None] = mapped_column(JSONB)
    error_message: Mapped[str | None] = mapped_column(Text)
    novel_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("novels.id", ondelete="SET NULL"), index=True
    )
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
