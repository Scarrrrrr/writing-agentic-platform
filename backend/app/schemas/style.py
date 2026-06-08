from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field

from app.models.style import StyleSampleType, AnalysisStatus


class StyleSampleCreate(BaseModel):
    title: str | None = Field(None, max_length=200)
    content: str
    sample_type: StyleSampleType = StyleSampleType.mixed


class StyleSampleResponse(BaseModel):
    id: UUID
    novel_id: UUID
    title: str | None = None
    content: str
    sample_type: StyleSampleType
    word_count: int
    embedding_status: AnalysisStatus
    file_name: str | None = None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class StyleProfileResponse(BaseModel):
    id: UUID
    novel_id: UUID
    analysis_status: AnalysisStatus
    style_fingerprint: dict | None = None
    few_shot_examples: list | dict
    sample_count: int
    analysis_metadata: dict
    error_message: str | None = None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class StyleAnalysisResponse(BaseModel):
    task_id: str | None = None
    status: str
    message: str
