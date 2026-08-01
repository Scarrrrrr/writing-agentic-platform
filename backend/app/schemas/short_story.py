from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field

from app.models.novel import NovelGenre
from app.models.short_story import ShortStoryStatus


class ShortStoryDesignRequest(BaseModel):
    """Input for AI-driven blueprint generation."""

    premise: str = Field(..., min_length=1, max_length=2000, description="一句话创意/点子")
    genre: NovelGenre = NovelGenre.other
    tone: str | None = Field(None, max_length=200)
    target_word_count: int | None = Field(None, ge=500, le=50000)
    custom_instructions: str | None = None
    model: str | None = None


class ShortStoryDesignUpsert(BaseModel):
    """User-editable blueprint fields (manual save)."""

    logline: str | None = None
    theme: str | None = None
    tone: str | None = Field(None, max_length=200)
    central_conflict: str | None = None
    protagonist: str | None = None
    setting: str | None = None
    structure: list[dict] | None = None
    ending: str | None = None
    target_word_count: int | None = Field(None, ge=500, le=50000)


class ShortStoryContentUpdate(BaseModel):
    """User-editable Markdown body for a short story."""

    content: str = ""


class ShortStoryDesignResponse(BaseModel):
    id: UUID
    novel_id: UUID
    logline: str | None = None
    theme: str | None = None
    tone: str | None = None
    central_conflict: str | None = None
    protagonist: str | None = None
    setting: str | None = None
    structure: list[dict] | dict | None = None
    ending: str | None = None
    target_word_count: int | None = None
    content: str | None = None
    word_count: int
    current_version: int
    status: ShortStoryStatus
    critique: dict | None = None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class ShortStoryVersionResponse(BaseModel):
    id: UUID
    short_story_id: UUID
    version: int
    content: str
    word_count: int
    source: str
    task_id: UUID | None = None
    critique: dict | None = None
    created_at: datetime

    model_config = {"from_attributes": True}


class ShortStoryGenerateRequest(BaseModel):
    temperature: float = Field(0.8, ge=0.0, le=1.0)
    max_tokens: int = Field(12000, ge=500, le=50000)
    custom_instructions: str | None = None
    auto_revise: bool = True
    model: str | None = None
