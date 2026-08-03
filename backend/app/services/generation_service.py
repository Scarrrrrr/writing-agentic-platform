import asyncio
import json
import uuid
from datetime import datetime, timezone

import structlog
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import NotFoundException, ValidationException
from app.models.chapter import Chapter, ChapterStatus, ChapterVersion
from app.models.generation import GenerationTask, TaskStatus
from app.models.novel import Novel
from app.models.short_story import ShortStoryDesign, ShortStoryStatus
from app.schemas.generation import GenerateRequest

logger = structlog.get_logger()


class GenerationService:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def create_task(
        self, novel_id: str, chapter_id: str, data: GenerateRequest
    ) -> GenerationTask:
        # Verify chapter exists
        result = await self.db.execute(
            select(Chapter).where(Chapter.id == uuid.UUID(chapter_id))
        )
        chapter = result.scalar_one_or_none()
        if not chapter:
            raise NotFoundException("Chapter", chapter_id)

        # Determine nodes based on mode
        if data.mode == "full":
            nodes = ["load_context", "expand_outline", "write_draft", "save_version"]
        elif data.mode == "draft_only":
            nodes = ["load_context", "write_draft", "save_version"]
        else:  # revise
            nodes = ["load_context", "write_draft", "save_version"]

        task = GenerationTask(
            novel_id=uuid.UUID(novel_id),
            chapter_id=uuid.UUID(chapter_id),
            thread_id=str(uuid.uuid4()),
            task_type=data.mode,
            status=TaskStatus.running,
            current_node=nodes[0] if nodes else None,
            nodes_completed=[],
            nodes_remaining=nodes,
            request_params=data.model_dump(),
            model_used=data.model or "mock-gpt-4",
        )
        self.db.add(task)

        # Update chapter status
        chapter.status = ChapterStatus.generating

        await self.db.flush()
        await self.db.refresh(task)
        logger.info("generation_task_created", task_id=str(task.id), mode=data.mode)
        return task

    async def create_short_story_task(self, novel_id: str, request_params: dict) -> GenerationTask:
        """Create a generation task for a one-shot short story (no chapter)."""
        novel_uuid = uuid.UUID(novel_id)
        active_task = (
            await self.db.execute(
                select(GenerationTask).where(
                    GenerationTask.novel_id == novel_uuid,
                    GenerationTask.task_type == "short_story",
                    GenerationTask.status.in_((TaskStatus.pending, TaskStatus.running)),
                ).limit(1)
            )
        ).scalar_one_or_none()
        if active_task:
            raise ValidationException("该短篇已有正在运行的一键成文任务")

        nodes = ["write_story", "critique_story", "save_version"]
        task = GenerationTask(
            novel_id=novel_uuid,
            chapter_id=None,
            thread_id=str(uuid.uuid4()),
            task_type="short_story",
            status=TaskStatus.running,
            current_node=nodes[0],
            nodes_completed=[],
            nodes_remaining=nodes,
            request_params=request_params,
            model_used=request_params.get("model") or "mock-gpt-4",
        )
        self.db.add(task)
        design = (
            await self.db.execute(
                select(ShortStoryDesign).where(ShortStoryDesign.novel_id == novel_uuid)
            )
        ).scalar_one_or_none()
        if design:
            design.status = ShortStoryStatus.generating
        await self.db.flush()
        await self.db.refresh(task)
        logger.info("short_story_task_created", task_id=str(task.id))
        return task

    async def complete_short_story_task(self, task_id: str, content: str, critique: dict | None = None) -> GenerationTask:
        """Mark a short-story task complete. Body persistence is handled by ShortStoryService."""
        task = await self.get_task(task_id)
        task.status = TaskStatus.completed
        task.current_node = None
        task.completed_at = datetime.now(timezone.utc)
        task.result_data = {"content": content, "word_count": len(content), "critique": critique}
        await self.db.flush()
        await self.db.refresh(task)
        logger.info("short_story_task_completed", task_id=str(task.id))
        return task

    async def list_tasks(
        self,
        user_id: str,
        task_type: str | None = None,
        novel_id: str | None = None,
    ) -> list[tuple[GenerationTask, str]]:
        """List generation tasks owned by a user, newest first."""
        query = (
            select(GenerationTask, Novel.title)
            .join(Novel, Novel.id == GenerationTask.novel_id)
            .where(Novel.user_id == uuid.UUID(user_id), Novel.deleted_at.is_(None))
        )
        if task_type:
            query = query.where(GenerationTask.task_type == task_type)
        if novel_id:
            query = query.where(GenerationTask.novel_id == uuid.UUID(novel_id))
        result = await self.db.execute(query.order_by(GenerationTask.created_at.desc()))
        return [(task, title) for task, title in result.all()]

    async def get_task(self, task_id: str, user_id: str | None = None) -> GenerationTask:
        query = select(GenerationTask).where(GenerationTask.id == uuid.UUID(task_id))
        if user_id:
            query = query.join(Novel, Novel.id == GenerationTask.novel_id).where(
                Novel.user_id == uuid.UUID(user_id)
            )
        result = await self.db.execute(query)
        task = result.scalar_one_or_none()
        if not task:
            raise NotFoundException("GenerationTask", task_id)
        return task

    async def fail_task(self, task_id: str, error: Exception) -> GenerationTask:
        """Persist a detached generation failure so polling clients can see it."""
        task = await self.get_task(task_id)
        task.status = TaskStatus.failed
        task.current_node = None
        task.error_message = str(error)[:2000]
        task.retryable = True
        task.completed_at = datetime.now(timezone.utc)
        if task.task_type == "short_story":
            design = (
                await self.db.execute(
                    select(ShortStoryDesign).where(ShortStoryDesign.novel_id == task.novel_id)
                )
            ).scalar_one_or_none()
            if design:
                design.status = (
                    ShortStoryStatus.reviewing if design.content else ShortStoryStatus.designing
                )
        await self.db.flush()
        await self.db.refresh(task)
        logger.error("generation_task_failed", task_id=task_id, error=str(error))
        return task

    async def reap_orphaned_tasks(self) -> int:
        """Fail tasks left active by a previous process, returning how many were reaped.

        Generation runs as an in-process asyncio task, so a restart (reload,
        crash, Ctrl-C) kills the coroutine before its except-branch can run and
        the row stays `running` forever — which keeps polling clients refetching
        every few seconds with nothing left to wait for. No process can pick that
        work back up, so it is failed at startup. `interrupted` is deliberately
        left alone: it is a persisted human-in-the-loop checkpoint, not an orphan.
        """
        orphans = (
            (
                await self.db.execute(
                    select(GenerationTask).where(
                        GenerationTask.status.in_((TaskStatus.pending, TaskStatus.running))
                    )
                )
            )
            .scalars()
            .all()
        )
        for task in orphans:
            await self.fail_task(str(task.id), RuntimeError("服务重启导致任务中断，请重新发起"))
            # fail_task resets short-story design status but not the chapter it
            # locked into `generating`, which would otherwise block the editor.
            if task.chapter_id:
                chapter = (
                    await self.db.execute(select(Chapter).where(Chapter.id == task.chapter_id))
                ).scalar_one_or_none()
                if chapter and chapter.status == ChapterStatus.generating:
                    chapter.status = (
                        ChapterStatus.reviewing if chapter.content else ChapterStatus.draft
                    )
        await self.db.flush()
        if orphans:
            logger.warning("orphaned_tasks_reaped", count=len(orphans))
        return len(orphans)

    async def complete_task(self, task_id: str, content: str) -> GenerationTask:
        """Complete a generation task and save the chapter version."""
        task = await self.get_task(task_id)

        # Save chapter version
        chapter_result = await self.db.execute(
            select(Chapter).where(Chapter.id == task.chapter_id).with_for_update()
        )
        chapter = chapter_result.scalar_one_or_none()
        if chapter:
            new_version = chapter.current_version + 1
            generation_source = (
                "agent_initial"
                if chapter.current_version == 0
                else "agent_revise"
                if task.task_type == "revise"
                else "agent_regenerate"
            )
            version_record = ChapterVersion(
                novel_id=task.novel_id,
                chapter_id=chapter.id,
                version=new_version,
                content=content,
                word_count=len(content),
                generation_source=generation_source,
                task_id=task.id,
            )
            self.db.add(version_record)

            chapter.content = content
            chapter.word_count = len(content)
            chapter.current_version = new_version
            chapter.status = ChapterStatus.reviewing

        task.status = TaskStatus.completed
        task.current_node = None
        task.completed_at = datetime.now(timezone.utc)
        task.result_data = {"content": content, "word_count": len(content)}

        await self.db.flush()
        await self.db.refresh(task)
        logger.info("generation_task_completed", task_id=str(task.id))
        return task

    async def cancel_task(self, task_id: str) -> GenerationTask:
        task = await self.get_task(task_id)
        if task.status in (TaskStatus.completed, TaskStatus.cancelled):
            raise ValidationException(f"Cannot cancel task in {task.status.value} status")

        task.status = TaskStatus.cancelled
        task.current_node = None
        task.completed_at = datetime.now(timezone.utc)

        # Reset chapter status
        if task.chapter_id:
            chapter_result = await self.db.execute(
                select(Chapter).where(Chapter.id == task.chapter_id)
            )
            chapter = chapter_result.scalar_one_or_none()
            if chapter:
                chapter.status = ChapterStatus.draft

        # Short stories have no chapter row; their workspace reads the design.
        if task.task_type == "short_story":
            design = (
                await self.db.execute(
                    select(ShortStoryDesign).where(ShortStoryDesign.novel_id == task.novel_id)
                )
            ).scalar_one_or_none()
            if design:
                design.status = (
                    ShortStoryStatus.reviewing if design.content else ShortStoryStatus.designing
                )

        await self.db.flush()
        await self.db.refresh(task)
        logger.info("generation_task_cancelled", task_id=str(task.id))
        return task

    async def resume_task(self, task_id: str, action: str, modifications: dict | None = None) -> GenerationTask:
        task = await self.get_task(task_id)
        if task.status != TaskStatus.interrupted:
            raise ValidationException("Task is not interrupted")

        if action == "approve" or action == "modify":
            task.status = TaskStatus.running
            if modifications and "expanded_outline" in modifications:
                task.interrupt_info = None
        elif action == "reject":
            task.status = TaskStatus.running
            # Reset to expand_outline node
            task.current_node = "expand_outline"

        await self.db.flush()
        await self.db.refresh(task)
        return task

    async def get_mock_content_for_chapter(self, chapter_id: str) -> str:
        """Generate mock content for MVP testing."""
        result = await self.db.execute(
            select(Chapter).where(Chapter.id == uuid.UUID(chapter_id))
        )
        chapter = result.scalar_one_or_none()
        title = chapter.title if chapter else "未知章节"

        return (
            f"# {title}\n\n"
            f"这是一个由 Mock LLM 生成的示例章节内容。\n\n"
            f"在正式环境中，这里将由 AI Agent 根据大纲、角色设定和世界观自动生成完整的小说正文。"
            f"生成过程会经历以下节点：\n\n"
            f"1. **加载上下文** - 加载小说设定、角色信息、前文摘要\n"
            f"2. **扩展大纲** - 将章节大纲扩展为详细的场景级细纲\n"
            f"3. **撰写草稿** - 根据细纲生成正文草稿\n"
            f"4. **保存版本** - 保存为新版本并更新统计\n\n"
            f"当前版本为 Mock 模式生成，用于前端开发和流程验证。"
            f"后续接入真实 LLM 后，将生成高质量的章节内容。\n\n"
            f"这段文字大约有两百多字，用于验证字数统计、版本管理、SSE 流式输出等核心功能的正常工作。"
        )
