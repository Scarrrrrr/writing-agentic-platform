import uuid

import structlog
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import NotFoundException
from app.models.character import Character, CharacterRole
from app.models.world_setting import WorldSetting, WorldSettingCategory
from app.schemas.character import CharacterCreate, CharacterUpdate
from app.schemas.world_setting import WorldSettingCreate, WorldSettingUpdate

logger = structlog.get_logger()


class KnowledgeService:
    def __init__(self, db: AsyncSession):
        self.db = db

    # --- Characters ---
    async def create_character(self, novel_id: str, data: CharacterCreate) -> Character:
        character = Character(
            novel_id=uuid.UUID(novel_id),
            name=data.name,
            role=data.role,
            description=data.description,
            appearance=data.appearance,
            personality=data.personality,
            background=data.background,
            relationships=data.relationships,
            tags=data.tags,
        )
        self.db.add(character)
        await self.db.flush()
        await self.db.refresh(character)
        logger.info("character_created", character_id=str(character.id))
        return character

    async def get_character(self, character_id: str) -> Character:
        result = await self.db.execute(select(Character).where(Character.id == uuid.UUID(character_id)))
        character = result.scalar_one_or_none()
        if not character:
            raise NotFoundException("Character", character_id)
        return character

    async def list_characters(self, novel_id: str, role: CharacterRole | None = None) -> list[Character]:
        query = select(Character).where(Character.novel_id == uuid.UUID(novel_id))
        if role:
            query = query.where(Character.role == role)
        result = await self.db.execute(query.order_by(Character.created_at))
        return list(result.scalars().all())

    async def update_character(self, character_id: str, data: CharacterUpdate) -> Character:
        character = await self.get_character(character_id)
        update_data = data.model_dump(exclude_unset=True)
        for key, value in update_data.items():
            setattr(character, key, value)
        await self.db.flush()
        await self.db.refresh(character)
        return character

    async def delete_character(self, character_id: str) -> None:
        character = await self.get_character(character_id)
        await self.db.delete(character)
        await self.db.flush()
        logger.info("character_deleted", character_id=character_id)

    # --- World Settings ---
    async def create_world_setting(self, novel_id: str, data: WorldSettingCreate) -> WorldSetting:
        setting = WorldSetting(
            novel_id=uuid.UUID(novel_id),
            category=data.category,
            title=data.title,
            content=data.content,
            tags=data.tags,
        )
        self.db.add(setting)
        await self.db.flush()
        await self.db.refresh(setting)
        logger.info("world_setting_created", setting_id=str(setting.id))
        return setting

    async def get_world_setting(self, setting_id: str) -> WorldSetting:
        result = await self.db.execute(select(WorldSetting).where(WorldSetting.id == uuid.UUID(setting_id)))
        setting = result.scalar_one_or_none()
        if not setting:
            raise NotFoundException("WorldSetting", setting_id)
        return setting

    async def list_world_settings(self, novel_id: str, category: WorldSettingCategory | None = None) -> list[WorldSetting]:
        query = select(WorldSetting).where(WorldSetting.novel_id == uuid.UUID(novel_id))
        if category:
            query = query.where(WorldSetting.category == category)
        result = await self.db.execute(query.order_by(WorldSetting.created_at))
        return list(result.scalars().all())

    async def update_world_setting(self, setting_id: str, data: WorldSettingUpdate) -> WorldSetting:
        setting = await self.get_world_setting(setting_id)
        update_data = data.model_dump(exclude_unset=True)
        for key, value in update_data.items():
            setattr(setting, key, value)
        await self.db.flush()
        await self.db.refresh(setting)
        return setting

    async def delete_world_setting(self, setting_id: str) -> None:
        setting = await self.get_world_setting(setting_id)
        await self.db.delete(setting)
        await self.db.flush()
        logger.info("world_setting_deleted", setting_id=setting_id)

    # --- Knowledge Search (MVP: simple text search) ---
    async def search_knowledge(self, novel_id: str, query: str, top_k: int = 5) -> list[dict]:
        """MVP: simple keyword search across characters and world settings."""
        results = []

        # Search characters
        char_result = await self.db.execute(
            select(Character).where(
                Character.novel_id == uuid.UUID(novel_id),
                Character.name.ilike(f"%{query}%") | Character.description.ilike(f"%{query}%"),
            ).limit(top_k)
        )
        for char in char_result.scalars().all():
            results.append({
                "id": str(char.id),
                "chunk_text": f"角色: {char.name}\n{char.description}",
                "source_type": "character",
                "source_id": str(char.id),
                "score": 0.8,
                "metadata": {"character_name": char.name},
            })

        # Search world settings
        ws_result = await self.db.execute(
            select(WorldSetting).where(
                WorldSetting.novel_id == uuid.UUID(novel_id),
                WorldSetting.title.ilike(f"%{query}%") | WorldSetting.content.ilike(f"%{query}%"),
            ).limit(top_k)
        )
        for ws in ws_result.scalars().all():
            results.append({
                "id": str(ws.id),
                "chunk_text": f"设定[{ws.category.value}]: {ws.title}\n{ws.content[:200]}",
                "source_type": "world_setting",
                "source_id": str(ws.id),
                "score": 0.7,
                "metadata": {"title": ws.title, "category": ws.category.value},
            })

        return results[:top_k]
