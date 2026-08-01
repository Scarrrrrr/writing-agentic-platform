from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.dependencies import get_current_user_id
from app.models.chapter import ChapterStatus
from app.schemas.chapter import (
    AnnotationCreate, AnnotationResponse, ChapterCreate, ChapterListResponse,
    ChapterReorder, ChapterResponse, ChapterUpdate, ChapterVersionResponse, DiffResponse,
)
from app.schemas.common import PaginatedResponse
from app.services.chapter_service import ChapterService

router = APIRouter()


@router.post("/novels/{novel_id}/chapters", response_model=ChapterResponse, status_code=201)
async def create_chapter(novel_id: str, data: ChapterCreate, db: AsyncSession = Depends(get_db)):
    service = ChapterService(db)
    chapter = await service.create(novel_id, data)
    return ChapterResponse.model_validate(chapter)


@router.get("/novels/{novel_id}/chapters", response_model=PaginatedResponse[ChapterListResponse])
async def list_chapters(
    novel_id: str,
    page: int = Query(1, ge=1),
    page_size: int = Query(100, ge=1, le=200),
    status: ChapterStatus | None = None,
    db: AsyncSession = Depends(get_db),
):
    service = ChapterService(db)
    chapters, total = await service.list_chapters(novel_id, page, page_size, status)
    items = [ChapterListResponse.model_validate(c) for c in chapters]
    return PaginatedResponse(total=total, page=page, page_size=page_size, items=items)


@router.get("/novels/{novel_id}/chapters/{chapter_id}", response_model=ChapterResponse)
async def get_chapter(novel_id: str, chapter_id: str, db: AsyncSession = Depends(get_db)):
    service = ChapterService(db)
    chapter = await service.get_by_id(chapter_id)
    return ChapterResponse.model_validate(chapter)


@router.patch("/novels/{novel_id}/chapters/{chapter_id}", response_model=ChapterResponse)
async def update_chapter(novel_id: str, chapter_id: str, data: ChapterUpdate, db: AsyncSession = Depends(get_db)):
    service = ChapterService(db)
    chapter = await service.update(chapter_id, data)
    return ChapterResponse.model_validate(chapter)


@router.delete("/novels/{novel_id}/chapters/{chapter_id}", status_code=204)
async def delete_chapter(novel_id: str, chapter_id: str, db: AsyncSession = Depends(get_db)):
    service = ChapterService(db)
    await service.delete(chapter_id)


@router.put("/novels/{novel_id}/chapters/reorder")
async def reorder_chapters(novel_id: str, data: ChapterReorder, db: AsyncSession = Depends(get_db)):
    service = ChapterService(db)
    chapters = await service.reorder(novel_id, data)
    return [ChapterListResponse.model_validate(c) for c in chapters]


@router.get("/novels/{novel_id}/chapters/{chapter_id}/versions")
async def get_versions(novel_id: str, chapter_id: str, db: AsyncSession = Depends(get_db)):
    service = ChapterService(db)
    versions = await service.get_versions(novel_id, chapter_id)
    return {"items": [ChapterVersionResponse.model_validate(v) for v in versions]}


@router.post(
    "/novels/{novel_id}/chapters/{chapter_id}/versions/{version}/restore",
    response_model=ChapterResponse,
)
async def restore_version(
    novel_id: str,
    chapter_id: str,
    version: int,
    db: AsyncSession = Depends(get_db),
):
    chapter = await ChapterService(db).restore_version(novel_id, chapter_id, version)
    await db.commit()
    return ChapterResponse.model_validate(chapter)


@router.get("/novels/{novel_id}/chapters/{chapter_id}/diff", response_model=DiffResponse)
async def get_diff(
    novel_id: str,
    chapter_id: str,
    from_version: int = Query(...),
    to_version: int = Query(...),
    db: AsyncSession = Depends(get_db),
):
    service = ChapterService(db)
    result = await service.get_diff(novel_id, chapter_id, from_version, to_version)
    return DiffResponse(**result)


# --- Annotations ---
@router.post("/novels/{novel_id}/chapters/{chapter_id}/annotations", response_model=AnnotationResponse, status_code=201)
async def create_annotation(
    novel_id: str,
    chapter_id: str,
    data: AnnotationCreate,
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    service = ChapterService(db)
    annotation = await service.create_annotation(chapter_id, novel_id, user_id, data)
    return AnnotationResponse.model_validate(annotation)


@router.get("/novels/{novel_id}/chapters/{chapter_id}/annotations")
async def get_annotations(
    novel_id: str,
    chapter_id: str,
    version: int | None = None,
    db: AsyncSession = Depends(get_db),
):
    service = ChapterService(db)
    annotations = await service.get_annotations(chapter_id, version)
    return {"items": [AnnotationResponse.model_validate(a) for a in annotations]}


@router.delete("/novels/{novel_id}/chapters/{chapter_id}/annotations/{annotation_id}", status_code=204)
async def delete_annotation(novel_id: str, chapter_id: str, annotation_id: str, db: AsyncSession = Depends(get_db)):
    service = ChapterService(db)
    await service.delete_annotation(annotation_id)
