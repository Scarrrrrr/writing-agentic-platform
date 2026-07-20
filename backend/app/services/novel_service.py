import uuid
from datetime import datetime, timedelta, timezone

import structlog
from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import NotFoundException
from app.models.novel import Novel, NovelGenre, NovelStatus
from app.schemas.novel import NovelCreate, NovelUpdate

logger = structlog.get_logger()

TRASH_RETENTION_DAYS = 30


class NovelService:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def create(self, user_id: str, data: NovelCreate) -> Novel:
        novel = Novel(
            user_id=uuid.UUID(user_id),
            title=data.title,
            work_type=data.work_type,
            genre=data.genre,
            target_word_count=data.target_word_count,
            target_audience=data.target_audience,
            description=data.description,
            global_instructions=data.global_instructions,
        )
        self.db.add(novel)
        await self.db.flush()
        await self.db.refresh(novel)
        logger.info("novel_created", novel_id=str(novel.id), title=novel.title)
        return novel

    async def get_by_id(
        self,
        novel_id: str,
        user_id: str | None = None,
        include_deleted: bool = False,
    ) -> Novel:
        query = select(Novel).where(Novel.id == uuid.UUID(novel_id))
        if user_id:
            query = query.where(Novel.user_id == uuid.UUID(user_id))
        if not include_deleted:
            query = query.where(Novel.deleted_at.is_(None))

        result = await self.db.execute(query)
        novel = result.scalar_one_or_none()
        if not novel:
            raise NotFoundException("Novel", novel_id)
        return novel

    async def cleanup_expired_trash(self, user_id: str | None = None) -> int:
        cutoff = datetime.now(timezone.utc) - timedelta(days=TRASH_RETENTION_DAYS)
        query = delete(Novel).where(Novel.deleted_at.is_not(None), Novel.deleted_at < cutoff)
        if user_id:
            query = query.where(Novel.user_id == uuid.UUID(user_id))

        result = await self.db.execute(query)
        await self.db.flush()
        deleted_count = result.rowcount or 0
        if deleted_count:
            logger.info("novel_trash_cleaned", count=deleted_count)
        return deleted_count

    async def list_novels(
        self,
        user_id: str,
        page: int = 1,
        page_size: int = 20,
        genre: NovelGenre | None = None,
        status: NovelStatus | None = None,
        search: str | None = None,
    ) -> tuple[list[Novel], int]:
        await self.cleanup_expired_trash(user_id)

        query = select(Novel).where(Novel.user_id == uuid.UUID(user_id), Novel.deleted_at.is_(None))
        count_query = select(func.count()).select_from(Novel).where(
            Novel.user_id == uuid.UUID(user_id),
            Novel.deleted_at.is_(None),
        )

        if genre:
            query = query.where(Novel.genre == genre)
            count_query = count_query.where(Novel.genre == genre)
        if status:
            query = query.where(Novel.status == status)
            count_query = count_query.where(Novel.status == status)
        if search:
            query = query.where(Novel.title.ilike(f"%{search}%"))
            count_query = count_query.where(Novel.title.ilike(f"%{search}%"))

        total = (await self.db.execute(count_query)).scalar() or 0
        query = query.order_by(Novel.updated_at.desc()).offset((page - 1) * page_size).limit(page_size)
        result = await self.db.execute(query)
        novels = list(result.scalars().all())
        return novels, total

    async def list_trash(
        self,
        user_id: str,
        page: int = 1,
        page_size: int = 20,
        search: str | None = None,
    ) -> tuple[list[Novel], int]:
        await self.cleanup_expired_trash(user_id)

        cutoff = datetime.now(timezone.utc) - timedelta(days=TRASH_RETENTION_DAYS)
        query = select(Novel).where(
            Novel.user_id == uuid.UUID(user_id),
            Novel.deleted_at.is_not(None),
            Novel.deleted_at >= cutoff,
        )
        count_query = select(func.count()).select_from(Novel).where(
            Novel.user_id == uuid.UUID(user_id),
            Novel.deleted_at.is_not(None),
            Novel.deleted_at >= cutoff,
        )

        if search:
            query = query.where(Novel.title.ilike(f"%{search}%"))
            count_query = count_query.where(Novel.title.ilike(f"%{search}%"))

        total = (await self.db.execute(count_query)).scalar() or 0
        query = query.order_by(Novel.deleted_at.desc()).offset((page - 1) * page_size).limit(page_size)
        result = await self.db.execute(query)
        novels = list(result.scalars().all())
        return novels, total

    async def update(self, novel_id: str, data: NovelUpdate, user_id: str | None = None) -> Novel:
        novel = await self.get_by_id(novel_id, user_id=user_id)
        update_data = data.model_dump(exclude_unset=True)
        for key, value in update_data.items():
            setattr(novel, key, value)
        await self.db.flush()
        await self.db.refresh(novel)
        return novel

    async def delete(self, novel_id: str, user_id: str | None = None) -> None:
        novel = await self.get_by_id(novel_id, user_id=user_id)
        novel.deleted_at = datetime.now(timezone.utc)
        await self.db.flush()
        logger.info("novel_moved_to_trash", novel_id=novel_id)

    async def restore(self, novel_id: str, user_id: str) -> Novel:
        novel = await self.get_by_id(novel_id, user_id=user_id, include_deleted=True)
        if not novel.deleted_at:
            return novel

        novel.deleted_at = None
        await self.db.flush()
        await self.db.refresh(novel)
        logger.info("novel_restored", novel_id=novel_id)
        return novel

    async def permanently_delete(self, novel_id: str, user_id: str) -> None:
        novel = await self.get_by_id(novel_id, user_id=user_id, include_deleted=True)
        await self.db.delete(novel)
        await self.db.flush()
        logger.info("novel_permanently_deleted", novel_id=novel_id)

    async def update_stats(self, novel_id: str) -> None:
        from app.models.chapter import Chapter

        novel = await self.get_by_id(novel_id)
        result = await self.db.execute(
            select(func.count(), func.coalesce(func.sum(Chapter.word_count), 0)).where(
                Chapter.novel_id == novel.id
            )
        )
        count, total_words = result.one()
        novel.chapter_count = count
        novel.total_word_count = total_words
        await self.db.flush()
