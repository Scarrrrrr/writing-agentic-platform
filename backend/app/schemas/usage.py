from datetime import date
from uuid import UUID

from pydantic import BaseModel


class UsageSummary(BaseModel):
    total_prompt_tokens: int = 0
    total_completion_tokens: int = 0
    total_tokens: int = 0
    total_cost_usd: float = 0.0
    total_requests: int = 0


class DailyUsage(BaseModel):
    date: date
    prompt_tokens: int = 0
    completion_tokens: int = 0
    cost_usd: float = 0.0
    requests: int = 0


class ModelUsage(BaseModel):
    tokens: int = 0
    cost_usd: float = 0.0


class UsageResponse(BaseModel):
    novel_id: UUID | None = None
    period: str
    summary: UsageSummary
    daily_breakdown: list[DailyUsage] = []
    by_model: dict[str, ModelUsage] = {}
