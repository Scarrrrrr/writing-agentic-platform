import uuid
from datetime import datetime, timedelta, timezone

import structlog
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.litellm_client import LLMCallUsage
from app.models.generation import TokenUsageLog

logger = structlog.get_logger()


class UsageService:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def get_usage(
        self, novel_id: str | None = None, period: str = "month"
    ) -> dict:
        query = select(TokenUsageLog)

        if novel_id:
            query = query.where(TokenUsageLog.novel_id == uuid.UUID(novel_id))

        # Filter by period
        cutoff = self._get_period_cutoff(period)
        if cutoff:
            query = query.where(TokenUsageLog.created_at >= cutoff)

        result = await self.db.execute(query)
        logs = list(result.scalars().all())

        # Summary
        total_prompt = sum(log.prompt_tokens for log in logs)
        total_completion = sum(log.completion_tokens for log in logs)
        total_tokens = sum(log.total_tokens for log in logs)
        total_cost = sum(log.cost_usd for log in logs)
        total_requests = len(logs)

        summary = {
            "total_prompt_tokens": total_prompt,
            "total_completion_tokens": total_completion,
            "total_tokens": total_tokens,
            "total_cost_usd": round(total_cost, 4),
            "total_requests": total_requests,
        }

        # Daily breakdown
        daily_map: dict[str, dict] = {}
        for log in logs:
            day = log.created_at.strftime("%Y-%m-%d") if log.created_at else "unknown"
            if day not in daily_map:
                daily_map[day] = {"date": day, "prompt_tokens": 0, "completion_tokens": 0, "cost_usd": 0.0, "requests": 0}
            daily_map[day]["prompt_tokens"] += log.prompt_tokens
            daily_map[day]["completion_tokens"] += log.completion_tokens
            daily_map[day]["cost_usd"] += log.cost_usd
            daily_map[day]["requests"] += 1

        daily_breakdown = sorted(daily_map.values(), key=lambda x: x["date"], reverse=True)

        # By model
        model_map: dict[str, dict] = {}
        for log in logs:
            model = log.model
            if model not in model_map:
                model_map[model] = {"tokens": 0, "cost_usd": 0.0}
            model_map[model]["tokens"] += log.total_tokens
            model_map[model]["cost_usd"] += log.cost_usd

        return {
            "novel_id": novel_id,
            "period": period,
            "summary": summary,
            "daily_breakdown": daily_breakdown,
            "by_model": model_map,
        }

    async def log_usage(
        self,
        novel_id: str | None,
        model: str,
        prompt_tokens: int = 0,
        completion_tokens: int = 0,
        cost_usd: float = 0.0,
        task_id: str | None = None,
        chapter_id: str | None = None,
        node_name: str | None = None,
        latency_ms: int | None = None,
    ) -> TokenUsageLog:
        log = TokenUsageLog(
            novel_id=uuid.UUID(novel_id) if novel_id else None,
            task_id=uuid.UUID(task_id) if task_id else None,
            chapter_id=uuid.UUID(chapter_id) if chapter_id else None,
            node_name=node_name,
            model=model,
            prompt_tokens=prompt_tokens,
            completion_tokens=completion_tokens,
            total_tokens=prompt_tokens + completion_tokens,
            cost_usd=cost_usd,
            latency_ms=latency_ms,
        )
        self.db.add(log)
        await self.db.flush()
        return log

    def _get_period_cutoff(self, period: str) -> datetime | None:
        # Timezone-aware to match `created_at` (DateTime(timezone=True)).
        now = datetime.now(timezone.utc)
        if period == "day":
            return now - timedelta(days=1)
        elif period == "week":
            return now - timedelta(weeks=1)
        elif period == "month":
            return now - timedelta(days=30)
        return None  # "all"


async def record_usage_batch(
    records: list[LLMCallUsage],
    *,
    novel_id: str | None,
    task_id: str | None = None,
    chapter_id: str | None = None,
) -> None:
    """Persist a batch of collected LLM usage records to `token_usage_logs`.

    Opens its own DB session so it can be called from detached background tasks
    after the request session has closed. No-op when there is nothing to record.
    `novel_id` may be None for account-level flows (style analysis, manuscript
    import); those rows still count towards the global usage summary, they just
    do not belong to any one novel. Never raises — usage logging must not break
    generation.
    """
    if not records:
        return

    from app.database import async_session_factory

    try:
        async with async_session_factory() as db:
            service = UsageService(db)
            for r in records:
                await service.log_usage(
                    novel_id=novel_id,
                    model=r.model,
                    prompt_tokens=r.prompt_tokens,
                    completion_tokens=r.completion_tokens,
                    cost_usd=r.cost_usd,
                    task_id=task_id,
                    chapter_id=chapter_id,
                    node_name=r.node_name,
                    latency_ms=r.latency_ms,
                )
            await db.commit()
    except Exception as e:  # noqa: BLE001 - usage logging is best-effort
        logger.warning("usage_persist_failed", error=str(e), count=len(records))
