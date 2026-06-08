import enum
import uuid

from pgvector.sqlalchemy import Vector
from sqlalchemy import Enum, ForeignKey, Integer, String, Text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TimestampMixin, UUIDMixin


class EmbeddingSourceType(str, enum.Enum):
    character = "character"
    world_setting = "world_setting"
    style_sample = "style_sample"
    chapter_summary = "chapter_summary"
    outline = "outline"
    custom = "custom"


class KnowledgeEmbedding(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "knowledge_embeddings"

    novel_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("novels.id", ondelete="CASCADE"), nullable=False, index=True)
    source_type: Mapped[EmbeddingSourceType] = mapped_column(Enum(EmbeddingSourceType, name="embedding_source_type"), nullable=False)
    source_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True))
    chunk_text: Mapped[str] = mapped_column(Text, nullable=False)
    embedding: Mapped[list[float] | None] = mapped_column(Vector(1536), nullable=True)
    chunk_index: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    metadata_: Mapped[dict] = mapped_column("metadata", JSONB, default=dict, nullable=False)
