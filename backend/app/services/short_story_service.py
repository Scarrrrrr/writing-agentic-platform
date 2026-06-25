import uuid

import structlog
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import NotFoundException
from app.models.novel import Novel
from app.models.short_story import ShortStoryDesign, ShortStoryStatus
from app.schemas.short_story import ShortStoryDesignUpsert

logger = structlog.get_logger()


# Blueprint fields that AI design / manual upsert may write.
_BLUEPRINT_FIELDS = (
    "logline", "theme", "tone", "central_conflict",
    "protagonist", "setting", "structure", "ending", "target_word_count",
)


class ShortStoryService:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def _get_or_create(self, novel_id: str) -> ShortStoryDesign:
        nid = uuid.UUID(novel_id)
        result = await self.db.execute(
            select(ShortStoryDesign).where(ShortStoryDesign.novel_id == nid)
        )
        design = result.scalar_one_or_none()
        if design is None:
            design = ShortStoryDesign(novel_id=nid)
            self.db.add(design)
            await self.db.flush()
            await self.db.refresh(design)
        return design

    async def get_design(self, novel_id: str) -> ShortStoryDesign:
        result = await self.db.execute(
            select(ShortStoryDesign).where(ShortStoryDesign.novel_id == uuid.UUID(novel_id))
        )
        design = result.scalar_one_or_none()
        if not design:
            raise NotFoundException("ShortStoryDesign", novel_id)
        return design

    async def upsert_design(self, novel_id: str, data: ShortStoryDesignUpsert) -> ShortStoryDesign:
        design = await self._get_or_create(novel_id)
        update_data = data.model_dump(exclude_unset=True)
        for key, value in update_data.items():
            setattr(design, key, value)
        await self.db.flush()
        await self.db.refresh(design)
        logger.info("short_story_design_upserted", novel_id=novel_id)
        return design

    async def apply_ai_design(self, novel_id: str, blueprint: dict) -> ShortStoryDesign:
        """Persist an AI-generated blueprint dict onto the design row."""
        design = await self._get_or_create(novel_id)
        for key in _BLUEPRINT_FIELDS:
            if key in blueprint and blueprint[key] is not None:
                setattr(design, key, blueprint[key])
        await self.db.flush()
        await self.db.refresh(design)
        logger.info("short_story_design_ai_applied", novel_id=novel_id)
        return design

    async def save_content(
        self, novel_id: str, content: str, critique: dict | None = None
    ) -> ShortStoryDesign:
        """Write back the generated body and refresh the novel word count.

        Short stories have no chapters, so we update ``Novel.total_word_count``
        directly here rather than through ``NovelService.update_stats`` (which
        aggregates over ``Chapter``).
        """
        design = await self._get_or_create(novel_id)
        word_count = len(content)
        design.content = content
        design.word_count = word_count
        design.critique = critique
        design.status = ShortStoryStatus.reviewing

        novel = (
            await self.db.execute(select(Novel).where(Novel.id == uuid.UUID(novel_id)))
        ).scalar_one_or_none()
        if novel:
            novel.total_word_count = word_count
            novel.chapter_count = 1

        await self.db.flush()
        await self.db.refresh(design)
        logger.info("short_story_content_saved", novel_id=novel_id, word_count=word_count)
        return design
