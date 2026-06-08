from fastapi import APIRouter, Depends, UploadFile, File, Form
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.schemas.style import StyleAnalysisResponse, StyleProfileResponse, StyleSampleCreate, StyleSampleResponse
from app.services.style_service import StyleService

router = APIRouter()


@router.post("/novels/{novel_id}/style-samples", response_model=StyleSampleResponse, status_code=201)
async def create_style_sample(
    novel_id: str,
    file: UploadFile = File(...),
    title: str | None = Form(None),
    sample_type: str = Form("mixed"),
    db: AsyncSession = Depends(get_db),
):
    content = await file.read()
    text = content.decode("utf-8")
    data = StyleSampleCreate(title=title or file.filename, content=text, sample_type=sample_type)
    service = StyleService(db)
    sample = await service.create_sample(novel_id, data, file_name=file.filename)
    return StyleSampleResponse.model_validate(sample)


@router.get("/novels/{novel_id}/style-samples")
async def list_style_samples(novel_id: str, db: AsyncSession = Depends(get_db)):
    service = StyleService(db)
    samples = await service.list_samples(novel_id)
    return {"items": [StyleSampleResponse.model_validate(s) for s in samples]}


@router.delete("/novels/{novel_id}/style-samples/{sample_id}", status_code=204)
async def delete_style_sample(novel_id: str, sample_id: str, db: AsyncSession = Depends(get_db)):
    service = StyleService(db)
    await service.delete_sample(sample_id)


@router.post("/novels/{novel_id}/style-analysis", response_model=StyleAnalysisResponse, status_code=202)
async def trigger_style_analysis(novel_id: str, db: AsyncSession = Depends(get_db)):
    service = StyleService(db)
    profile = await service.trigger_analysis(novel_id)
    return StyleAnalysisResponse(
        status=profile.analysis_status.value,
        message="文风分析任务已完成" if profile.analysis_status.value == "completed" else "文风分析进行中",
    )


@router.get("/novels/{novel_id}/style-profile", response_model=StyleProfileResponse)
async def get_style_profile(novel_id: str, db: AsyncSession = Depends(get_db)):
    service = StyleService(db)
    profile = await service.get_profile(novel_id)
    return StyleProfileResponse.model_validate(profile)
