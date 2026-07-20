from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.dependencies import get_current_user_id
from app.models.novel import NovelGenre, NovelStatus
from app.schemas.common import PaginatedResponse
from app.schemas.novel import (
    NovelAnalysis,
    NovelAnalyzeRequest,
    NovelCreate,
    NovelImportRequest,
    NovelListResponse,
    NovelResponse,
    NovelTrashResponse,
    NovelUpdate,
)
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


@router.post("/novels/import/analyze", response_model=NovelAnalysis)
async def analyze_manuscript(
    data: NovelAnalyzeRequest,
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """Analyze a pasted manuscript into structured project context (no persistence)."""
    result = await NovelImportService(db).analyze(data.content, model=data.model)
    return NovelAnalysis.model_validate(result)


@router.post("/novels/import", response_model=NovelResponse, status_code=201)
async def import_novel(
    data: NovelImportRequest,
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """Create a project from the reviewed analysis and the original manuscript."""
    novel = await NovelImportService(db).create_from_import(user_id, data)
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
