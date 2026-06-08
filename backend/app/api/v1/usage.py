from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.schemas.usage import UsageResponse
from app.services.usage_service import UsageService

router = APIRouter()


@router.get("/novels/{novel_id}/usage", response_model=UsageResponse)
async def get_novel_usage(
    novel_id: str,
    period: str = Query("month", pattern="^(day|week|month|all)$"),
    db: AsyncSession = Depends(get_db),
):
    service = UsageService(db)
    result = await service.get_usage(novel_id=novel_id, period=period)
    return UsageResponse(**result)


@router.get("/usage/summary", response_model=UsageResponse)
async def get_global_usage(
    period: str = Query("month", pattern="^(day|week|month|all)$"),
    db: AsyncSession = Depends(get_db),
):
    service = UsageService(db)
    result = await service.get_usage(period=period)
    return UsageResponse(**result)
