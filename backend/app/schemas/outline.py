from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field


class OutlineUpsert(BaseModel):
    title: str | None = Field(None, max_length=200)
    content: str | None = None
    structure: list[dict] | None = None
    nodes: list[dict] | None = None


class OutlineResponse(BaseModel):
    id: UUID
    novel_id: UUID
    title: str
    content: str | None = None
    nodes: list | dict | None = Field(default=None, validation_alias="structure")
    version: int
    is_active: bool
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True, "populate_by_name": True}


class OutlineVersionResponse(BaseModel):
    id: UUID
    outline_id: UUID
    version: int
    content: str
    structure: dict | list | None = None
    change_note: str | None = None
    created_at: datetime | None = None

    model_config = {"from_attributes": True}
