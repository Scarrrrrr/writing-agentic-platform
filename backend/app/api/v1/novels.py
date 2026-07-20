import asyncio
from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import ValidationException
from app.database import get_db
from app.dependencies import get_current_user_id
from app.models.novel import NovelGenre, NovelStatus
from app.schemas.common import PaginatedResponse
from app.schemas.novel import (
    ImportTaskCreate,
    ImportTaskResponse,
    NovelCreate,
    NovelImportRequest,
    NovelListResponse,
    NovelResponse,
    NovelTrashResponse,
    NovelUpdate,
)
from app.services.import_task_service import ImportTaskService, run_import_analysis
from app.services.novel_import_service import NovelImportService
from app.services.novel_service import NovelService

router = APIRouter()


@router.post("/novels", response_model=NovelResponse, status_code=201)
async def create_novel(
    data: NovelCreate,
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    service = NovelService(db)
    novel = await service.create(user_id, data)
    return NovelResponse.model_validate(novel)


@router.post("/novels/import/tasks", response_model=ImportTaskResponse, status_code=202)
async def create_import_task(
    data: ImportTaskCreate,
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """Submit a manuscript for background AI analysis.

    Returns immediately with a ``running`` task; the analysis continues
    server-side even after the user leaves the page. Poll the task to see when
    it completes, then create a project from the reviewed result.
    """
    task = await ImportTaskService(db).create(user_id, data.content, data.model)
    task_id = str(task.id)
    # Commit before scheduling so the detached job can load the row.
    await db.commit()
    asyncio.create_task(run_import_analysis(task_id))
    return ImportTaskResponse.model_validate(task)


@router.get("/novels/import/tasks", response_model=list[ImportTaskResponse])
async def list_import_tasks(
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    tasks = await ImportTaskService(db).list_tasks(user_id)
    return [ImportTaskResponse.model_validate(t) for t in tasks]


@router.get("/novels/import/tasks/{task_id}", response_model=ImportTaskResponse)
async def get_import_task(
    task_id: str,
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    task = await ImportTaskService(db).get(task_id, user_id)
    return ImportTaskResponse.model_validate(task)


@router.delete("/novels/import/tasks/{task_id}", status_code=204)
async def delete_import_task(
    task_id: str,
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    await ImportTaskService(db).delete(task_id, user_id)


@router.post("/novels/import", response_model=NovelResponse, status_code=201)
async def import_novel(
    data: NovelImportRequest,
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """Create a project from the reviewed analysis and the original manuscript.

    Source text comes from either an inline ``source_content`` or a completed
    background analysis task (``task_id``); when a task is used it is linked to
    the new novel.
    """
    task_service = ImportTaskService(db)
    source = data.source_content
    if data.task_id is not None:
        task = await task_service.get(str(data.task_id), user_id)
        source = task.source_content
    if not source:
        raise ValidationException("source_content or task_id is required")

    resolved = data.model_copy(update={"source_content": source})
    novel = await NovelImportService(db).create_from_import(user_id, resolved)
    if data.task_id is not None:
        await task_service.mark_converted(str(data.task_id), str(novel.id))
    return NovelResponse.model_validate(novel)


@router.get("/novels", response_model=PaginatedResponse[NovelListResponse])
async def list_novels(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    genre: NovelGenre | None = None,
    status: NovelStatus | None = None,
    search: str | None = None,
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    service = NovelService(db)
    novels, total = await service.list_novels(user_id, page, page_size, genre, status, search)
    items = [NovelListResponse.model_validate(n) for n in novels]
    return PaginatedResponse(total=total, page=page, page_size=page_size, items=items)


@router.get("/novels/trash", response_model=PaginatedResponse[NovelTrashResponse])
async def list_trashed_novels(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    search: str | None = None,
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    service = NovelService(db)
    novels, total = await service.list_trash(user_id, page, page_size, search)
    items = [NovelTrashResponse.model_validate(n) for n in novels]
    return PaginatedResponse(total=total, page=page, page_size=page_size, items=items)


@router.get("/novels/{novel_id}", response_model=NovelResponse)
async def get_novel(
    novel_id: str,
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    service = NovelService(db)
    novel = await service.get_by_id(novel_id, user_id=user_id)
    return NovelResponse.model_validate(novel)


@router.patch("/novels/{novel_id}", response_model=NovelResponse)
async def update_novel(
    novel_id: str,
    data: NovelUpdate,
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    service = NovelService(db)
    novel = await service.update(novel_id, data, user_id=user_id)
    return NovelResponse.model_validate(novel)


@router.delete("/novels/{novel_id}", status_code=204)
async def delete_novel(
    novel_id: str,
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    service = NovelService(db)
    await service.delete(novel_id, user_id=user_id)


@router.post("/novels/{novel_id}/restore", response_model=NovelResponse)
async def restore_novel(
    novel_id: str,
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    service = NovelService(db)
    novel = await service.restore(novel_id, user_id)
    return NovelResponse.model_validate(novel)


@router.delete("/novels/{novel_id}/permanent", status_code=204)
async def permanently_delete_novel(
    novel_id: str,
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    service = NovelService(db)
    await service.permanently_delete(novel_id, user_id)
