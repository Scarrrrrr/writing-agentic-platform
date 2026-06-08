from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field

from app.models.world_setting import WorldSettingCategory


class WorldSettingCreate(BaseModel):
    category: WorldSettingCategory = WorldSettingCategory.other
    title: str = Field(..., min_length=1, max_length=200)
    content: str
    tags: list[str] = []


class WorldSettingUpdate(BaseModel):
    category: WorldSettingCategory | None = None
    title: str | None = Field(None, min_length=1, max_length=200)
    content: str | None = None
    tags: list[str] | None = None
    is_active: bool | None = None


class WorldSettingResponse(BaseModel):
    id: UUID
    novel_id: UUID
    category: WorldSettingCategory
    title: str
    content: str
    tags: list[str]
    is_active: bool
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}
