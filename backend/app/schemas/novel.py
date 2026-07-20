from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field

from app.models.novel import NovelGenre, NovelStatus, WorkType


class NovelCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    work_type: WorkType = WorkType.long
    genre: NovelGenre = NovelGenre.other
    target_word_count: int | None = Field(None, ge=1000, le=5000000)
    target_audience: str | None = Field(None, max_length=200)
    description: str | None = Field(None, max_length=2000)
    global_instructions: str | None = None


class NovelUpdate(BaseModel):
    title: str | None = Field(None, min_length=1, max_length=200)
    genre: NovelGenre | None = None
    target_word_count: int | None = Field(None, ge=1000, le=5000000)
    target_audience: str | None = Field(None, max_length=200)
    description: str | None = Field(None, max_length=2000)
    global_instructions: str | None = None
    status: NovelStatus | None = None


class NovelResponse(BaseModel):
    id: UUID
    title: str
    work_type: WorkType
    genre: NovelGenre
    target_word_count: int | None = None
    target_audience: str | None = None
    description: str | None = None
    global_instructions: str | None = None
    style_profile: dict | None = None
    chapter_count: int
    total_word_count: int
    status: NovelStatus
    created_at: datetime
    updated_at: datetime
    deleted_at: datetime | None = None

    model_config = {"from_attributes": True}


class NovelListResponse(BaseModel):
    id: UUID
    title: str
    work_type: WorkType
    genre: NovelGenre
    status: NovelStatus
    chapter_count: int
    total_word_count: int
    created_at: datetime
    updated_at: datetime
    deleted_at: datetime | None = None

    model_config = {"from_attributes": True}


class NovelTrashResponse(BaseModel):
    id: UUID
    title: str
    work_type: WorkType
    genre: NovelGenre
    status: NovelStatus
    chapter_count: int
    total_word_count: int
    created_at: datetime
    updated_at: datetime
    deleted_at: datetime

    model_config = {"from_attributes": True}
