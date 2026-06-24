import asyncio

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
from app.core.litellm_client import llm_client
from app.core.streaming import stream_manager
from app.database import get_db
from app.schemas.generation import (
    ContinueRequest, GenerateRequest, GenerateResponse, ResumeRequest,
    RewriteRequest, TaskStatusResponse,
)
from app.services.generation_service import GenerationService
from app.services.novel_service import NovelService

router = APIRouter()


@router.post("/novels/{novel_id}/chapters/{chapter_id}/generate", response_model=GenerateResponse, status_code=202)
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
    asyncio.create_task(_run_generation(str(task.id), novel_id, chapter_id, data))

    return GenerateResponse(
        task_id=task.id,
        thread_id=task.thread_id,
        status=task.status,
        current_node=task.current_node,
        stream_url=f"/api/v1/generation/tasks/{task.id}/stream",
    )


@router.get("/generation/tasks/{task_id}/stream")
async def stream_generation(task_id: str):
    """SSE streaming endpoint for generation tasks."""
    return StreamingResponse(
        stream_manager.stream_events(task_id),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@router.get("/generation/tasks/{task_id}", response_model=TaskStatusResponse)
async def get_task_status(task_id: str, db: AsyncSession = Depends(get_db)):
    service = GenerationService(db)
    task = await service.get_task(task_id)
    return TaskStatusResponse.model_validate(task)


@router.post("/generation/tasks/{task_id}/resume", status_code=202)
async def resume_task(task_id: str, data: ResumeRequest, db: AsyncSession = Depends(get_db)):
    service = GenerationService(db)
    task = await service.resume_task(task_id, data.action, data.modifications)
    return {"task_id": str(task.id), "status": task.status.value}


@router.post("/generation/tasks/{task_id}/cancel")
async def cancel_task(task_id: str, db: AsyncSession = Depends(get_db)):
    service = GenerationService(db)
    task = await service.cancel_task(task_id)
    return {"task_id": str(task.id), "status": task.status.value}


@router.post("/novels/{novel_id}/chapters/{chapter_id}/rewrite")
async def rewrite_text(
    novel_id: str,
    chapter_id: str,
    data: RewriteRequest,
    db: AsyncSession = Depends(get_db),
):
    """Rewrite selected text with SSE streaming."""
    async def generate():
        prompt = [
            {"role": "system", "content": "你是一位专业小说作家，请根据指令重写指定段落。"},
            {"role": "user", "content": f"请重写以下段落。\n\n指令：{data.instruction}\n\n原文：{data.selected_text}\n\n前文：{data.context_before or ''}\n\n后文：{data.context_after or ''}"},
        ]
        async for token in llm_client.acompletion_stream(prompt, temperature=data.temperature, node_name="write_draft"):
            yield f"event: token\ndata: {{\"text\": \"{token}\"}}\n\n"
        yield "event: complete\ndata: {}\n\n"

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
        prompt = [
            {"role": "system", "content": "你是一位专业小说作家，请续写以下内容。"},
            {"role": "user", "content": f"请续写以下内容。\n\n已有内容：{data.preceding_text}\n\n续写要求：{data.instruction}"},
        ]
        async for token in llm_client.acompletion_stream(prompt, temperature=data.temperature, max_tokens=data.max_tokens, node_name="write_draft"):
            yield f"event: token\ndata: {{\"text\": \"{token}\"}}\n\n"
        yield "event: complete\ndata: {}\n\n"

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

    state: dict = {
        "task_id": task_id,
        "novel_id": novel_id,
        "chapter_id": chapter_id,
        "max_revisions": 3,
        "revision_count": 0,
        "memory_context": {},
    }

    try:
        # Node 1: load_context
        await stream_manager.emit_node_start(task_id, "load_context")
        await asyncio.sleep(0.5)
        await stream_manager.emit_node_complete(task_id, "load_context", "上下文加载完成")

        # Node 2: expand_outline (only for full mode)
        if data.mode == "full":
            await stream_manager.emit_node_start(task_id, "expand_outline")
            outline_text = await llm_client.completion([], node_name="expand_outline")
            state["expanded_outline"] = outline_text
            await stream_manager.emit_node_complete(task_id, "expand_outline", outline_text[:100])

        # Node 3: write_draft (streaming)
        await stream_manager.emit_node_start(task_id, "write_draft")
        content_parts = []
        async for token in llm_client.acompletion_stream([], node_name="write_draft"):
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

        await stream_manager.emit_complete(task_id, chapter_id, 1, len(content))
        await stream_manager.emit_node_complete(task_id, "save_version")

    except Exception as e:
        await stream_manager.emit_error(task_id, "GENERATION_ERROR", str(e), retryable=True)
    finally:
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
