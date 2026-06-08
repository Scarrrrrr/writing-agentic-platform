from uuid import UUID

from pydantic import BaseModel, Field

from app.models.knowledge import EmbeddingSourceType


class KnowledgeSearchRequest(BaseModel):
    query: str
    source_types: list[EmbeddingSourceType] | None = None
    top_k: int = Field(5, ge=1, le=20)
    min_score: float = Field(0.7, ge=0.0, le=1.0)


class KnowledgeSearchResult(BaseModel):
    id: UUID
    chunk_text: str
    source_type: EmbeddingSourceType
    source_id: UUID | None = None
    score: float
    metadata: dict = {}

    model_config = {"from_attributes": True}


class KnowledgeSearchResponse(BaseModel):
    results: list[KnowledgeSearchResult]
