from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field

from app.models.generation import TaskStatus


class GenerateRequest(BaseModel):
    mode: str = Field("full", pattern="^(full|draft_only|revise)$")
    custom_instructions: str | None = None
    temperature: float = Field(0.7, ge=0.0, le=1.0)
    max_tokens: int = Field(8000, ge=100, le=50000)
    model: str | None = None


class TaskResponse(BaseModel):
    """Unified generation-task representation returned by generate / status / resume / cancel."""

    id: UUID
    thread_id: str | None = None
    novel_id: UUID
    novel_title: str | None = None
    chapter_id: UUID | None = None
    mode: str | None = Field(default=None, validation_alias="task_type")
    status: TaskStatus
    current_node: str | None = None
    nodes_completed: list[str] = []
    nodes_remaining: list[str] = []
    interrupt_info: dict | None = None
    result_data: dict | None = None
    error_message: str | None = None
    model_used: str | None = None
    created_at: datetime
    updated_at: datetime
    completed_at: datetime | None = None

    model_config = {"from_attributes": True, "populate_by_name": True}


class ResumeRequest(BaseModel):
    action: str = Field(..., pattern="^(approve|reject|modify)$")
    modified_content: str | None = None
    feedback: str | None = None


class RewriteRequest(BaseModel):
    selected_text: str
    instruction: str
    context_before: str | None = None
    context_after: str | None = None
    temperature: float = Field(0.7, ge=0.0, le=1.0)


class ContinueRequest(BaseModel):
    preceding_text: str
    instruction: str = ""
    max_tokens: int = Field(2000, ge=100, le=10000)
    temperature: float = Field(0.7, ge=0.0, le=1.0)
