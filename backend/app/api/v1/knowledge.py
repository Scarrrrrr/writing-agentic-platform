from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.schemas.knowledge import KnowledgeSearchRequest, KnowledgeSearchResponse
from app.services.knowledge_service import KnowledgeService

router = APIRouter()


@router.post("/novels/{novel_id}/knowledge/search", response_model=KnowledgeSearchResponse)
async def search_knowledge(
    novel_id: str,
    data: KnowledgeSearchRequest,
    db: AsyncSession = Depends(get_db),
):
    service = KnowledgeService(db)
    results = await service.search_knowledge(novel_id, data.query, data.top_k)
    return KnowledgeSearchResponse(results=results)
