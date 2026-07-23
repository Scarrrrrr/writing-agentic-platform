"""Background manuscript-analysis tasks.

The AI analysis of a full manuscript can take a while, so it runs as a
detached background job rather than blocking the request. The flow:

1. ``create`` persists a task (status ``running``) and returns immediately.
2. The API schedules ``run_import_analysis`` via ``asyncio.create_task`` — it
   runs in the server process and survives the user navigating away.
3. The user polls the task list / detail; once ``completed`` they review the
   stored ``result`` and create a project from it (linking ``novel_id``).
"""

import uuid
from datetime import datetime, timezone

import structlog
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.agent.import_nodes import analyze_manuscript_node
from app.core.exceptions import NotFoundException
from app.core.litellm_client import UsageCollector
from app.models.import_task import ManuscriptImportTask
from app.services.usage_service import record_usage_batch

logger = structlog.get_logger()


class ImportTaskService:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def create(self, user_id: str, content: str, model: str | None) -> ManuscriptImportTask:
        task = ManuscriptImportTask(
            user_id=uuid.UUID(user_id),
            status="running",
            model=model,
            source_content=content,
            source_char_count=len(content),
        )
        self.db.add(task)
        await self.db.flush()
        await self.db.refresh(task)
        logger.info("import_task_created", task_id=str(task.id), chars=len(content))
        return task

    async def list_tasks(self, user_id: str) -> list[ManuscriptImportTask]:
        result = await self.db.execute(
            select(ManuscriptImportTask)
            .where(ManuscriptImportTask.user_id == uuid.UUID(user_id))
            .order_by(ManuscriptImportTask.created_at.desc())
        )
        return list(result.scalars().all())

    async def get(self, task_id: str, user_id: str) -> ManuscriptImportTask:
        result = await self.db.execute(
            select(ManuscriptImportTask).where(
                ManuscriptImportTask.id == uuid.UUID(task_id),
                ManuscriptImportTask.user_id == uuid.UUID(user_id),
            )
        )
        task = result.scalar_one_or_none()
        if not task:
            raise NotFoundException("ManuscriptImportTask", task_id)
        return task

    async def delete(self, task_id: str, user_id: str) -> None:
        task = await self.get(task_id, user_id)
        await self.db.delete(task)
        await self.db.flush()
        logger.info("import_task_deleted", task_id=task_id)

    async def mark_converted(self, task_id: str, novel_id: str) -> None:
        result = await self.db.execute(
            select(ManuscriptImportTask).where(ManuscriptImportTask.id == uuid.UUID(task_id))
        )
        task = result.scalar_one_or_none()
        if task:
            task.novel_id = uuid.UUID(novel_id)
            await self.db.flush()


async def run_import_analysis(task_id: str) -> None:
    """Detached background job: analyze the manuscript and store the result.

    Opens its own DB session (the request's session is already closed by the
    time this runs). Any failure is recorded on the task as ``failed``.
    """
    from app.database import async_session_factory

    async with async_session_factory() as db:
        result = await db.execute(
            select(ManuscriptImportTask).where(ManuscriptImportTask.id == uuid.UUID(task_id))
        )
        task = result.scalar_one_or_none()
        if not task:
            logger.warning("import_task_missing", task_id=task_id)
            return

        # Collect usage around the whole attempt so a failed analysis still
        # accounts for the tokens it burned.
        with UsageCollector() as usage:
            try:
                analysis = await analyze_manuscript_node(task.source_content, model=task.model)
                task.result = analysis
                task.title = analysis.get("title") or "导入的作品"
                task.status = "completed"
                task.completed_at = datetime.now(timezone.utc)
                await db.commit()
                logger.info("import_task_completed", task_id=task_id)
            except Exception as e:  # noqa: BLE001 - record any failure on the task
                # The failure is in the LLM node (no DB writes precede it), so
                # the task row is still clean and attached — just mark it failed.
                task.status = "failed"
                task.error_message = str(e)[:2000]
                task.completed_at = datetime.now(timezone.utc)
                await db.commit()
                logger.error("import_task_failed", task_id=task_id, error=str(e))

        # Account-level flow: the project does not exist yet, so there is no
        # novel to attribute the spend to.
        await record_usage_batch(usage.records, novel_id=None)
