from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field

from app.models.character import CharacterRole


class CharacterCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    role: CharacterRole = CharacterRole.supporting
    description: str
    appearance: str | None = None
    personality: str | None = None
    background: str | None = None
    relationships: list[dict] = []
    tags: list[str] = []


class CharacterUpdate(BaseModel):
    name: str | None = Field(None, min_length=1, max_length=100)
    role: CharacterRole | None = None
    description: str | None = None
    appearance: str | None = None
    personality: str | None = None
    background: str | None = None
    relationships: list[dict] | None = None
    tags: list[str] | None = None
    is_active: bool | None = None


class CharacterResponse(BaseModel):
    id: UUID
    novel_id: UUID
    name: str
    role: CharacterRole
    description: str
    appearance: str | None = None
    personality: str | None = None
    background: str | None = None
    relationships: list | dict
    tags: list[str]
    is_active: bool
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}
