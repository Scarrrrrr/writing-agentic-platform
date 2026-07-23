import asyncio

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.dependencies import get_current_user_id
from app.schemas.style import StyleAnalysisResponse, StyleProfileResponse, StyleSampleCreate, StyleSampleResponse
from app.services.style_service import StyleService, enum_value, run_style_analysis

router = APIRouter()


@router.post("/style-samples", response_model=StyleSampleResponse, status_code=201)
async def create_style_sample(
    data: StyleSampleCreate,
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    service = StyleService(db)
    sample = await service.create_sample(user_id, data)
    return StyleSampleResponse.model_validate(sample)


@router.get("/style-samples")
async def list_style_samples(
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    service = StyleService(db)
    samples = await service.list_samples(user_id)
    return {"items": [StyleSampleResponse.model_validate(s) for s in samples]}


@router.delete("/style-samples/{sample_id}", status_code=204)
async def delete_style_sample(
    sample_id: str,
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    service = StyleService(db)
    await service.delete_sample(user_id, sample_id)


@router.post("/style-analysis", response_model=StyleAnalysisResponse, status_code=202)
async def trigger_style_analysis(
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """Kick off background AI analysis of the user's style samples.

    Returns immediately with a ``processing`` profile; the analysis continues
    server-side. Poll ``GET /style-profile`` to see when it lands.
    """
    service = StyleService(db)
    profile = await service.trigger_analysis(user_id)
    # Commit before scheduling so the detached job sees the `processing` row.
    await db.commit()
    asyncio.create_task(run_style_analysis(user_id))
    return StyleAnalysisResponse(
        status=enum_value(profile.analysis_status),
        message="文风分析已开始，完成后会自动更新",
    )


@router.get("/style-profile", response_model=StyleProfileResponse)
async def get_style_profile(
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    service = StyleService(db)
    profile = await service.get_profile(user_id)
    return StyleProfileResponse.model_validate(profile)
