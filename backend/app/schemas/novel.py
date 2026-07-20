from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field

from app.models.character import CharacterRole
from app.models.novel import NovelGenre, NovelStatus, WorkType
from app.models.world_setting import WorldSettingCategory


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


# --- Manuscript import (analyze existing full text into project context) ---

class ImportedCharacter(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    role: CharacterRole = CharacterRole.supporting
    description: str = ""
    appearance: str | None = None
    personality: str | None = None
    background: str | None = None


class ImportedWorldSetting(BaseModel):
    category: WorldSettingCategory = WorldSettingCategory.other
    title: str = Field(..., min_length=1, max_length=200)
    content: str = ""


class NovelAnalysis(BaseModel):
    title: str = ""
    genre: NovelGenre = NovelGenre.other
    description: str = ""
    synopsis: str = ""
    tone: str = ""
    themes: list[str] = []
    characters: list[ImportedCharacter] = []
    world_settings: list[ImportedWorldSetting] = []
    global_instructions: str = ""


class NovelImportRequest(BaseModel):
    """The (possibly user-edited) analysis plus the original manuscript.

    Either ``source_content`` (inline manuscript) or ``task_id`` (a completed
    background analysis task whose stored manuscript is used) must be provided.
    """

    title: str = Field(..., min_length=1, max_length=200)
    genre: NovelGenre = NovelGenre.other
    description: str | None = Field(None, max_length=2000)
    global_instructions: str | None = None
    characters: list[ImportedCharacter] = []
    world_settings: list[ImportedWorldSetting] = []
    source_content: str | None = Field(None, max_length=1_000_000)
    task_id: UUID | None = None


class ImportTaskCreate(BaseModel):
    content: str = Field(..., min_length=50, max_length=1_000_000)
    model: str | None = None


class ImportTaskResponse(BaseModel):
    id: UUID
    status: str
    model: str | None = None
    source_char_count: int
    title: str | None = None
    result: NovelAnalysis | None = None
    error_message: str | None = None
    novel_id: UUID | None = None
    created_at: datetime
    updated_at: datetime
    completed_at: datetime | None = None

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
