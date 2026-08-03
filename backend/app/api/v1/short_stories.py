"""API routes for the short-story design & generation workflow."""

import asyncio

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.agent.short_story_nodes import (
    build_write_messages,
    critique_story_node,
    design_story_node,
    revise_story_node,
    route_after_story_critique,
)
from app.core.litellm_client import UsageCollector, llm_client
from app.core.streaming import stream_manager
from app.core.task_registry import task_registry
from app.database import get_db
from app.schemas.generation import TaskResponse
from app.schemas.short_story import (
    ShortStoryContentUpdate,
    ShortStoryDesignRequest,
    ShortStoryDesignResponse,
    ShortStoryDesignUpsert,
    ShortStoryGenerateRequest,
    ShortStoryVersionResponse,
)
from app.services.generation_service import GenerationService
from app.services.novel_service import NovelService
from app.services.short_story_service import ShortStoryService
from app.services.usage_service import record_usage_batch

router = APIRouter()


@router.get("/novels/{novel_id}/short-story", response_model=ShortStoryDesignResponse)
async def get_short_story(novel_id: str, db: AsyncSession = Depends(get_db)):
    design = await ShortStoryService(db).get_design(novel_id)
    return ShortStoryDesignResponse.model_validate(design)


@router.put("/novels/{novel_id}/short-story", response_model=ShortStoryDesignResponse)
async def save_short_story_design(
    novel_id: str, data: ShortStoryDesignUpsert, db: AsyncSession = Depends(get_db)
):
    # Ensure the novel exists before writing a blueprint for it.
    await NovelService(db).get_by_id(novel_id)
    design = await ShortStoryService(db).upsert_design(novel_id, data)
    await db.commit()
    return ShortStoryDesignResponse.model_validate(design)


@router.patch("/novels/{novel_id}/short-story/content", response_model=ShortStoryDesignResponse)
async def update_short_story_content(
    novel_id: str, data: ShortStoryContentUpdate, db: AsyncSession = Depends(get_db)
):
    await NovelService(db).get_by_id(novel_id)
    service = ShortStoryService(db)
    existing = await service.get_design(novel_id)
    design = await service.save_content(
        novel_id,
        data.content,
        existing.critique,
        source="human_edit",
    )
    await db.commit()
    return ShortStoryDesignResponse.model_validate(design)


@router.get(
    "/novels/{novel_id}/short-story/versions",
    response_model=list[ShortStoryVersionResponse],
)
async def list_short_story_versions(
    novel_id: str,
    db: AsyncSession = Depends(get_db),
):
    versions = await ShortStoryService(db).list_versions(novel_id)
    return [ShortStoryVersionResponse.model_validate(version) for version in versions]


@router.post(
    "/novels/{novel_id}/short-story/versions/{version}/restore",
    response_model=ShortStoryDesignResponse,
)
async def restore_short_story_version(
    novel_id: str,
    version: int,
    db: AsyncSession = Depends(get_db),
):
    design = await ShortStoryService(db).restore_version(novel_id, version)
    await db.commit()
    return ShortStoryDesignResponse.model_validate(design)


@router.post("/novels/{novel_id}/short-story/design", response_model=ShortStoryDesignResponse)
async def ai_design_short_story(
    novel_id: str, data: ShortStoryDesignRequest, db: AsyncSession = Depends(get_db)
):
    """Generate a story blueprint from a one-line premise and persist it."""
    await NovelService(db).get_by_id(novel_id)
    with UsageCollector() as usage:
        blueprint = await design_story_node(
            premise=data.premise,
            genre=data.genre.value,
            tone=data.tone,
            target_word_count=data.target_word_count,
            custom_instructions=data.custom_instructions,
            model=data.model,
        )
    design = await ShortStoryService(db).apply_ai_design(novel_id, blueprint)
    await db.commit()
    await record_usage_batch(usage.records, novel_id=novel_id)
    return ShortStoryDesignResponse.model_validate(design)


@router.post("/novels/{novel_id}/short-story/generate", response_model=TaskResponse, status_code=202)
async def generate_short_story(
    novel_id: str, data: ShortStoryGenerateRequest, db: AsyncSession = Depends(get_db)
):
    # Blueprint must exist before generating the body.
    await ShortStoryService(db).get_design(novel_id)
    task = await GenerationService(db).create_short_story_task(novel_id, data.model_dump())
    await db.commit()

    # No producer-side queue here on purpose: users are expected to leave this
    # page, and an unconsumed full-story stream would retain every token in
    # memory. Progress is published to whoever is currently subscribed to the
    # task's SSE stream (node events only) and persisted on the task row.
    runner = asyncio.create_task(_run_short_story_generation(str(task.id), novel_id, data))
    task_registry.register(str(task.id), runner)

    return TaskResponse.model_validate(task)


async def _run_short_story_generation(task_id: str, novel_id: str, data: ShortStoryGenerateRequest):
    """Background pipeline: write_story -> (critique_story <-> revise_story) -> save.

    Short-story flow: one-shot body, then optional auto-revise loop. No
    cross-chapter memory, no entity check.
    """
    from app.database import async_session_factory

    usage = UsageCollector()
    usage.__enter__()
    try:
        # Load the blueprint.
        async with async_session_factory() as db:
            design = await ShortStoryService(db).get_design(novel_id)
            blueprint = {
                "logline": design.logline,
                "theme": design.theme,
                "tone": design.tone,
                "central_conflict": design.central_conflict,
                "protagonist": design.protagonist,
                "setting": design.setting,
                "structure": design.structure,
                "ending": design.ending,
                "target_word_count": design.target_word_count,
            }

        # Node 1: write_story (streaming).
        await stream_manager.emit_node_start(task_id, "write_story")
        messages = build_write_messages(blueprint, data.custom_instructions)
        parts: list[str] = []
        async for token in llm_client.acompletion_stream(
            messages,
            temperature=data.temperature,
            max_tokens=data.max_tokens,
            model=data.model,
            node_name="write_story",
        ):
            parts.append(token)
            await stream_manager.emit_token(task_id, token, node="write_story")
        content = "".join(parts)
        await stream_manager.emit_node_complete(task_id, "write_story", content[:100])

        # Nodes 2-3: critique_story <-> revise_story loop.
        critique: dict | None = None
        if data.auto_revise:
            revision_count = 0
            while True:
                await stream_manager.emit_node_start(task_id, "critique_story")
                critique = await critique_story_node(blueprint, content, model=data.model)
                await stream_manager.emit_node_complete(
                    task_id, "critique_story", f"综合 {critique.get('overall_score', 0):.2f}"
                )

                if route_after_story_critique(critique, revision_count) != "revise":
                    break

                await stream_manager.emit_node_start(task_id, "revise_story")
                content = await revise_story_node(blueprint, content, critique, model=data.model)
                revision_count += 1
                await stream_manager.emit_node_complete(
                    task_id, "revise_story", f"第 {revision_count} 次修订完成"
                )

        # Node 4: save.
        await stream_manager.emit_node_start(task_id, "save_version")
        async with async_session_factory() as db:
            await ShortStoryService(db).save_content(
                novel_id,
                content,
                critique,
                source="ai_generation",
                task_id=task_id,
            )
            await GenerationService(db).complete_short_story_task(task_id, content, critique)
            await db.commit()

        await stream_manager.emit_node_complete(task_id, "save_version")
        # Terminal event goes last: subscribers close their stream on it.
        await stream_manager.emit_complete(task_id, novel_id, 1, len(content))

    except asyncio.CancelledError:
        # The cancel endpoint owns the row status; just close out the client.
        await stream_manager.emit_error(
            task_id, "GENERATION_CANCELLED", "任务已停止", retryable=False
        )
        raise
    except Exception as e:
        async with async_session_factory() as db:
            await GenerationService(db).fail_task(task_id, e)
            await db.commit()
        await stream_manager.emit_error(task_id, "GENERATION_ERROR", str(e), retryable=True)
    finally:
        usage.__exit__(None, None, None)
        await record_usage_batch(usage.records, novel_id=novel_id, task_id=task_id)
        await stream_manager.close_stream(task_id)
