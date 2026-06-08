from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models.character import CharacterRole
from app.schemas.character import CharacterCreate, CharacterResponse, CharacterUpdate
from app.services.knowledge_service import KnowledgeService

router = APIRouter()


@router.post("/novels/{novel_id}/characters", response_model=CharacterResponse, status_code=201)
async def create_character(novel_id: str, data: CharacterCreate, db: AsyncSession = Depends(get_db)):
    service = KnowledgeService(db)
    character = await service.create_character(novel_id, data)
    return CharacterResponse.model_validate(character)


@router.get("/novels/{novel_id}/characters")
async def list_characters(
    novel_id: str,
    role: CharacterRole | None = None,
    db: AsyncSession = Depends(get_db),
):
    service = KnowledgeService(db)
    characters = await service.list_characters(novel_id, role)
    return {"items": [CharacterResponse.model_validate(c) for c in characters]}


@router.get("/novels/{novel_id}/characters/{character_id}", response_model=CharacterResponse)
async def get_character(novel_id: str, character_id: str, db: AsyncSession = Depends(get_db)):
    service = KnowledgeService(db)
    character = await service.get_character(character_id)
    return CharacterResponse.model_validate(character)


@router.patch("/novels/{novel_id}/characters/{character_id}", response_model=CharacterResponse)
async def update_character(novel_id: str, character_id: str, data: CharacterUpdate, db: AsyncSession = Depends(get_db)):
    service = KnowledgeService(db)
    character = await service.update_character(character_id, data)
    return CharacterResponse.model_validate(character)


@router.delete("/novels/{novel_id}/characters/{character_id}", status_code=204)
async def delete_character(novel_id: str, character_id: str, db: AsyncSession = Depends(get_db)):
    service = KnowledgeService(db)
    await service.delete_character(character_id)
