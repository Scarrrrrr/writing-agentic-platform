import asyncio
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.agent.graph import route_after_critique
from app.agent.nodes import (
    critique_style_node,
    entity_check_node,
    revise_node,
    update_memory_node,
)
from app.core.litellm_client import UsageCollector, llm_client
from app.core.streaming import SSEEvent, stream_manager
from app.core.task_registry import task_registry
from app.database import get_db
from app.dependencies import get_current_user_id
from app.models.generation import TaskStatus
from app.schemas.generation import (
    ContinueRequest, GenerateRequest, ResumeRequest,
    RewriteRequest, TaskResponse,
)
from app.services.generation_service import GenerationService
from app.services.novel_service import NovelService
from app.services.usage_service import record_usage_batch

router = APIRouter()


@router.post("/novels/{novel_id}/chapters/{chapter_id}/generate", response_model=TaskResponse, status_code=202)
async def generate_chapter(
    novel_id: str,
    chapter_id: str,
    data: GenerateRequest,
    db: AsyncSession = Depends(get_db),
):
    service = GenerationService(db)
    task = await service.create_task(novel_id, chapter_id, data)

    # Create SSE stream and start generation in background
    stream_manager.create_stream(str(task.id))
    runner = asyncio.create_task(_run_generation(str(task.id), novel_id, chapter_id, data))
    task_registry.register(str(task.id), runner)

    return TaskResponse.model_validate(task)


@router.get("/generation/tasks/{task_id}/stream")
async def stream_generation(task_id: str, db: AsyncSession = Depends(get_db)):
    """SSE streaming endpoint for generation tasks.

    Chapter generation buffers producer-side, so it just drains that queue.
    Background jobs (short story) keep no buffer and are consumed through a
    subscriber-owned stream, node events only — the client is expected to come
    and go, and the finished body is fetched from the database, not replayed.
    """
    task = await GenerationService(db).get_task(task_id)
    # Read everything needed up front: the session is torn down before the
    # streaming body runs, so the ORM object must not be touched inside it.
    task_type = task.task_type
    is_active = task.status in (TaskStatus.pending, TaskStatus.running, TaskStatus.interrupted)
    error_message = task.error_message
    novel_id = str(task.novel_id)
    word_count = (task.result_data or {}).get("word_count", 0)

    if task_type != "short_story":
        events = stream_manager.stream_events(task_id)
    elif is_active:
        events = stream_manager.subscribe_events(task_id, include_tokens=False)
    else:
        events = _terminal_event(task_id, novel_id, word_count, error_message)

    return StreamingResponse(
        events,
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


async def _terminal_event(
    task_id: str, novel_id: str, word_count: int, error_message: str | None
):
    """Close out a client that connected after the task already finished."""
    if error_message:
        yield SSEEvent("error", {
            "error_code": "GENERATION_ERROR",
            "message": error_message,
            "retryable": True,
        }).to_sse()
    else:
        yield SSEEvent("complete", {
            "chapter_id": novel_id,
            "version": 1,
            "word_count": word_count,
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }).to_sse()


@router.get("/generation/tasks", response_model=list[TaskResponse])
async def list_generation_tasks(
    task_type: str | None = None,
    novel_id: str | None = None,
    db: AsyncSession = Depends(get_db),
    user_id: str = Depends(get_current_user_id),
):
    rows = await GenerationService(db).list_tasks(user_id, task_type, novel_id)
    return [
        TaskResponse.model_validate(task).model_copy(update={"novel_title": title})
        for task, title in rows
    ]


@router.get("/generation/tasks/{task_id}", response_model=TaskResponse)
async def get_task_status(
    task_id: str,
    db: AsyncSession = Depends(get_db),
    user_id: str = Depends(get_current_user_id),
):
    service = GenerationService(db)
    task = await service.get_task(task_id, user_id)
    return TaskResponse.model_validate(task)


@router.post("/generation/tasks/{task_id}/resume", response_model=TaskResponse, status_code=202)
async def resume_task(task_id: str, data: ResumeRequest, db: AsyncSession = Depends(get_db)):
    service = GenerationService(db)
    modifications = {"expanded_outline": data.modified_content} if data.modified_content else None
    task = await service.resume_task(task_id, data.action, modifications)
    return TaskResponse.model_validate(task)


@router.post("/generation/tasks/{task_id}/cancel", response_model=TaskResponse)
async def cancel_task(task_id: str, db: AsyncSession = Depends(get_db)):
    service = GenerationService(db)
    task = await service.cancel_task(task_id)
    await db.commit()
    # Persisting `cancelled` is not enough on its own: without interrupting the
    # coroutine it would keep calling the LLM and overwrite the row on finish.
    # A miss here is fine — the row is already terminal either way.
    task_registry.cancel(task_id)
    return TaskResponse.model_validate(task)


@router.post("/novels/{novel_id}/chapters/{chapter_id}/rewrite")
async def rewrite_text(
    novel_id: str,
    chapter_id: str,
    data: RewriteRequest,
    db: AsyncSession = Depends(get_db),
):
    """Rewrite selected text with SSE streaming."""
    async def generate():
        with UsageCollector() as usage:
            prompt = [
                {"role": "system", "content": "你是一位专业小说作家，请根据指令重写指定段落。"},
                {"role": "user", "content": f"请重写以下段落。\n\n指令：{data.instruction}\n\n原文：{data.selected_text}\n\n前文：{data.context_before or ''}\n\n后文：{data.context_after or ''}"},
            ]
            async for token in llm_client.acompletion_stream(prompt, temperature=data.temperature, node_name="write_draft"):
                yield f"event: token\ndata: {{\"text\": \"{token}\"}}\n\n"
            yield "event: complete\ndata: {}\n\n"
        await record_usage_batch(usage.records, novel_id=novel_id, chapter_id=chapter_id)

    return StreamingResponse(generate(), media_type="text/event-stream")


@router.post("/novels/{novel_id}/chapters/{chapter_id}/continue")
async def continue_writing(
    novel_id: str,
    chapter_id: str,
    data: ContinueRequest,
    db: AsyncSession = Depends(get_db),
):
    """Continue writing with SSE streaming."""
    async def generate():
        with UsageCollector() as usage:
            prompt = [
                {"role": "system", "content": "你是一位专业小说作家，请续写以下内容。"},
                {"role": "user", "content": f"请续写以下内容。\n\n已有内容：{data.preceding_text}\n\n续写要求：{data.instruction}"},
            ]
            async for token in llm_client.acompletion_stream(prompt, temperature=data.temperature, max_tokens=data.max_tokens, node_name="write_draft"):
                yield f"event: token\ndata: {{\"text\": \"{token}\"}}\n\n"
            yield "event: complete\ndata: {}\n\n"
        await record_usage_batch(usage.records, novel_id=novel_id, chapter_id=chapter_id)

    return StreamingResponse(generate(), media_type="text/event-stream")


async def _run_generation(task_id: str, novel_id: str, chapter_id: str, data: GenerateRequest):
    """Background task that drives the generation pipeline.

    Mirrors the LangGraph node order from the agent spec:
      load_context -> expand_outline -> write_draft -> critique_style
      -> (revise <-> critique_style)* -> entity_check -> update_memory -> save_version
    Mock LLM responses make the loop converge on first try; revise_loop is
    exercised when overall_score < threshold.
    """
    from app.database import async_session_factory
    from app.models.chapter import Chapter
    from app.models.novel import Novel
    from sqlalchemy import select

    # Load chapter & novel context up front so prompts are non-empty in
    # real-LLM mode. (Mock mode ignores messages, but real providers reject
    # empty `messages`.)
    chapter_title = chapter_outline = novel_title = novel_genre = global_instructions = ""
    async with async_session_factory() as db:
        chapter = (await db.execute(select(Chapter).where(Chapter.id == uuid.UUID(chapter_id)))).scalar_one_or_none()
        novel = (await db.execute(select(Novel).where(Novel.id == uuid.UUID(novel_id)))).scalar_one_or_none()
        if chapter:
            chapter_title = chapter.title or ""
            chapter_outline = chapter.outline_content or ""
        if novel:
            novel_title = novel.title or ""
            novel_genre = getattr(novel.genre, "value", None) or str(novel.genre or "")
            global_instructions = novel.global_instructions or ""

    brief = (
        f"《{novel_title or '未命名作品'}》（题材：{novel_genre or '不限'}）\n"
        f"全局写作要求：{global_instructions or '无'}\n"
        f"本章标题：{chapter_title or '未命名章节'}\n"
        f"本章大纲：{chapter_outline or '（暂无大纲，请根据标题与题材合理展开）'}"
    )
    extra = f"\n\n额外指令：{data.custom_instructions}" if data.custom_instructions else ""

    state: dict = {
        "task_id": task_id,
        "novel_id": novel_id,
        "chapter_id": chapter_id,
        "model": data.model,
        "temperature": data.temperature,
        "max_tokens": data.max_tokens,
        "chapter_outline": chapter_outline or chapter_title,
        "novel_global_instructions": global_instructions,
        "max_revisions": 3,
        "revision_count": 0,
        "memory_context": {},
    }

    usage = UsageCollector()
    usage.__enter__()
    try:
        # Node 1: load_context
        await stream_manager.emit_node_start(task_id, "load_context")
        await asyncio.sleep(0.3)
        await stream_manager.emit_node_complete(task_id, "load_context", "上下文加载完成")

        # Node 2: expand_outline (only for full mode)
        if data.mode == "full":
            await stream_manager.emit_node_start(task_id, "expand_outline")
            outline_messages = [
                {"role": "system", "content": "你是一位资深小说策划专家，请将本章大纲扩展为详细的场景级细纲。"},
                {"role": "user", "content": brief + extra},
            ]
            outline_text = await llm_client.completion(
                outline_messages,
                model=data.model,
                temperature=data.temperature,
                max_tokens=data.max_tokens,
                node_name="expand_outline",
            )
            state["expanded_outline"] = outline_text
            await stream_manager.emit_node_complete(task_id, "expand_outline", outline_text[:100])

        # Node 3: write_draft (streaming)
        await stream_manager.emit_node_start(task_id, "write_draft")
        writing_brief = state.get("expanded_outline") or brief
        draft_messages = [
            {"role": "system", "content": "你是一位专业小说作家，文笔细腻。请根据写作纲要创作本章正文，直接输出正文，不要附加解释或标题。"},
            {"role": "user", "content": writing_brief + extra},
        ]
        content_parts = []
        async for token in llm_client.acompletion_stream(
            draft_messages,
            model=data.model,
            temperature=data.temperature,
            max_tokens=data.max_tokens,
            node_name="write_draft",
        ):
            content_parts.append(token)
            await stream_manager.emit_token(task_id, token, node="write_draft")
        content = "".join(content_parts)
        state["draft"] = content
        await stream_manager.emit_node_complete(task_id, "write_draft", content[:100])

        # Nodes 4–5: critique_style <-> revise loop (skipped in draft_only mode)
        if data.mode != "draft_only":
            content = await _critique_revise_loop(task_id, state)

            # Node 6: entity_check
            await stream_manager.emit_node_start(task_id, "entity_check")
            entity_update = await entity_check_node(state)
            state.update(entity_update)
            preview = f"实体 {len(entity_update.get('detected_entities', []))} 个，冲突 {len(entity_update.get('entity_conflicts', []))} 个"
            await stream_manager.emit_node_complete(task_id, "entity_check", preview)

            # Node 7: update_memory
            await stream_manager.emit_node_start(task_id, "update_memory")
            memory_update = await update_memory_node(state)
            state.update(memory_update)
            summary = memory_update.get("memory_context", {}).get("latest_chapter_summary", "")
            await stream_manager.emit_node_complete(task_id, "update_memory", summary[:100])

        # Node 8: save_version
        await stream_manager.emit_node_start(task_id, "save_version")
        async with async_session_factory() as db:
            service = GenerationService(db)
            task = await service.complete_task(task_id, content)
            await NovelService(db).update_stats(novel_id)
            await db.commit()

        await stream_manager.emit_node_complete(task_id, "save_version")
        await stream_manager.emit_complete(task_id, chapter_id, 1, len(content))

    except asyncio.CancelledError:
        # The cancel endpoint already persisted the terminal status; only the
        # client still needs telling. Re-raise so the loop sees a real cancel.
        await stream_manager.emit_error(
            task_id, "GENERATION_CANCELLED", "任务已停止", retryable=False
        )
        raise
    except Exception as e:
        await stream_manager.emit_error(task_id, "GENERATION_ERROR", str(e), retryable=True)
    finally:
        usage.__exit__(None, None, None)
        await record_usage_batch(
            usage.records, novel_id=novel_id, task_id=task_id, chapter_id=chapter_id
        )
        await stream_manager.close_stream(task_id)


async def _critique_revise_loop(task_id: str, state: dict) -> str:
    """Run critique_style and route through revise until the draft passes.

    Mutates `state` in place and returns the final draft content.
    """
    while True:
        await stream_manager.emit_node_start(task_id, "critique_style")
        critique_update = await critique_style_node(state)
        state.update(critique_update)
        critique = critique_update.get("critique") or {}
        preview = f"综合 {critique.get('overall_score', 0):.2f}"
        await stream_manager.emit_node_complete(task_id, "critique_style", preview)

        next_node = route_after_critique(state)
        if next_node != "revise":
            return state.get("draft", "")

        await stream_manager.emit_node_start(task_id, "revise")
        revise_update = await revise_node(state)
        state.update(revise_update)
        await stream_manager.emit_node_complete(
            task_id, "revise", f"第 {state['revision_count']} 次修订完成"
        )
