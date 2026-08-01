from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field

from app.models.chapter import ChapterStatus, GenerationSource, AnnotationType


class ChapterCreate(BaseModel):
    chapter_number: int
    title: str = Field(..., min_length=1, max_length=200)
    outline_content: str | None = None
    volume_id: str | None = None


class ChapterUpdate(BaseModel):
    title: str | None = Field(None, min_length=1, max_length=200)
    outline_content: str | None = None
    content: str | None = None
    chapter_number: int | None = None


class ChapterResponse(BaseModel):
    id: UUID
    novel_id: UUID
    chapter_number: int
    title: str
    outline_content: str | None = None
    content: str | None = None
    status: ChapterStatus
    word_count: int
    current_version: int
    volume_id: str | None = None
    metadata_: dict = Field(alias="metadata_", default={})
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class ChapterListResponse(BaseModel):
    id: UUID
    novel_id: UUID
    chapter_number: int
    title: str
    status: ChapterStatus
    word_count: int
    current_version: int
    volume_id: str | None = None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class ChapterReorder(BaseModel):
    chapter_ids: list[UUID]


class ChapterVersionResponse(BaseModel):
    id: UUID
    novel_id: UUID
    chapter_id: UUID
    version: int
    content: str
    word_count: int
    generation_source: GenerationSource | None = None
    task_id: UUID | None = None
    critique_score: float | None = None
    critique_notes: str | None = None
    created_at: datetime | None = None

    model_config = {"from_attributes": True}


class DiffItem(BaseModel):
    type: str  # insert / delete / equal
    text: str


class DiffResponse(BaseModel):
    from_version: int
    to_version: int
    diff: list[DiffItem]


class AnnotationCreate(BaseModel):
    text_start: int
    text_end: int
    selected_text: str | None = None
    content: str
    annotation_type: AnnotationType = AnnotationType.note
    version: int


class AnnotationResponse(BaseModel):
    id: UUID
    chapter_id: UUID
    novel_id: UUID
    version: int
    text_start: int
    text_end: int
    selected_text: str | None = None
    content: str
    annotation_type: AnnotationType
    is_resolved: bool
    created_at: datetime | None = None

    model_config = {"from_attributes": True}
