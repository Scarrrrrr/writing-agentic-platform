from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.schemas.outline import OutlineResponse, OutlineUpsert, OutlineVersionResponse
from app.services.outline_service import OutlineService

router = APIRouter()


@router.put("/novels/{novel_id}/outline", response_model=OutlineResponse)
async def upsert_outline(novel_id: str, data: OutlineUpsert, db: AsyncSession = Depends(get_db)):
    service = OutlineService(db)
    outline = await service.upsert(novel_id, data)
    return OutlineResponse.model_validate(outline)


@router.get("/novels/{novel_id}/outline", response_model=OutlineResponse)
async def get_outline(novel_id: str, db: AsyncSession = Depends(get_db)):
    service = OutlineService(db)
    outline = await service.get(novel_id)
    return OutlineResponse.model_validate(outline)


class OutlineImportRequest(BaseModel):
    content: str
    title: str | None = None


@router.post("/novels/{novel_id}/outline/import", response_model=OutlineResponse)
async def import_outline(
    novel_id: str,
    data: OutlineImportRequest,
    db: AsyncSession = Depends(get_db),
):
    title = data.title or "导入大纲"
    service = OutlineService(db)
    outline = await service.import_content(novel_id, data.content, title)
    return OutlineResponse.model_validate(outline)


@router.get("/novels/{novel_id}/outline/versions")
async def get_outline_versions(
    novel_id: str,
    page: int = Query(1, ge=1),
    page_size: int = Query(10, ge=1, le=50),
    db: AsyncSession = Depends(get_db),
):
    service = OutlineService(db)
    versions = await service.get_versions(novel_id, page, page_size)
    return {"items": [OutlineVersionResponse.model_validate(v) for v in versions]}
