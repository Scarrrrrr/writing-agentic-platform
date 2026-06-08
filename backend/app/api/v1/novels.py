from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.dependencies import get_current_user_id
from app.models.novel import NovelGenre, NovelStatus
from app.schemas.common import PaginatedResponse
from app.schemas.novel import NovelCreate, NovelListResponse, NovelResponse, NovelUpdate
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


@router.get("/novels/{novel_id}", response_model=NovelResponse)
async def get_novel(novel_id: str, db: AsyncSession = Depends(get_db)):
    service = NovelService(db)
    novel = await service.get_by_id(novel_id)
    return NovelResponse.model_validate(novel)


@router.patch("/novels/{novel_id}", response_model=NovelResponse)
async def update_novel(novel_id: str, data: NovelUpdate, db: AsyncSession = Depends(get_db)):
    service = NovelService(db)
    novel = await service.update(novel_id, data)
    return NovelResponse.model_validate(novel)


@router.delete("/novels/{novel_id}", status_code=204)
async def delete_novel(novel_id: str, db: AsyncSession = Depends(get_db)):
    service = NovelService(db)
    await service.delete(novel_id)
