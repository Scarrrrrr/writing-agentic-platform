from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models.world_setting import WorldSettingCategory
from app.schemas.world_setting import WorldSettingCreate, WorldSettingResponse, WorldSettingUpdate
from app.services.knowledge_service import KnowledgeService

router = APIRouter()


@router.post("/novels/{novel_id}/world-settings", response_model=WorldSettingResponse, status_code=201)
async def create_world_setting(novel_id: str, data: WorldSettingCreate, db: AsyncSession = Depends(get_db)):
    service = KnowledgeService(db)
    setting = await service.create_world_setting(novel_id, data)
    return WorldSettingResponse.model_validate(setting)


@router.get("/novels/{novel_id}/world-settings")
async def list_world_settings(
    novel_id: str,
    category: WorldSettingCategory | None = None,
    db: AsyncSession = Depends(get_db),
):
    service = KnowledgeService(db)
    settings = await service.list_world_settings(novel_id, category)
    return {"items": [WorldSettingResponse.model_validate(s) for s in settings]}


@router.get("/novels/{novel_id}/world-settings/{setting_id}", response_model=WorldSettingResponse)
async def get_world_setting(novel_id: str, setting_id: str, db: AsyncSession = Depends(get_db)):
    service = KnowledgeService(db)
    setting = await service.get_world_setting(setting_id)
    return WorldSettingResponse.model_validate(setting)


@router.patch("/novels/{novel_id}/world-settings/{setting_id}", response_model=WorldSettingResponse)
async def update_world_setting(novel_id: str, setting_id: str, data: WorldSettingUpdate, db: AsyncSession = Depends(get_db)):
    service = KnowledgeService(db)
    setting = await service.update_world_setting(setting_id, data)
    return WorldSettingResponse.model_validate(setting)


@router.delete("/novels/{novel_id}/world-settings/{setting_id}", status_code=204)
async def delete_world_setting(novel_id: str, setting_id: str, db: AsyncSession = Depends(get_db)):
    service = KnowledgeService(db)
    await service.delete_world_setting(setting_id)
