import difflib
import uuid

import structlog
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.exceptions import ConflictException, NotFoundException, ValidationException
from app.models.chapter import Annotation, AnnotationType, Chapter, ChapterStatus, ChapterVersion
from app.schemas.chapter import AnnotationCreate, ChapterCreate, ChapterReorder, ChapterUpdate

logger = structlog.get_logger()


class ChapterService:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def create(self, novel_id: str, data: ChapterCreate) -> Chapter:
        # Check for duplicate chapter_number
        existing = await self.db.execute(
            select(Chapter).where(
                Chapter.novel_id == uuid.UUID(novel_id),
                Chapter.chapter_number == data.chapter_number,
            )
        )
        if existing.scalar_one_or_none():
            raise ConflictException(f"Chapter number {data.chapter_number} already exists")

        chapter = Chapter(
            novel_id=uuid.UUID(novel_id),
            chapter_number=data.chapter_number,
            title=data.title,
            outline_content=data.outline_content,
            volume_id=data.volume_id,
        )
        self.db.add(chapter)
        await self.db.flush()
        await self.db.refresh(chapter)

        # Update novel stats
        await self._update_novel_stats(novel_id)
        logger.info("chapter_created", chapter_id=str(chapter.id))
        return chapter

    async def get_by_id(self, chapter_id: str) -> Chapter:
        result = await self.db.execute(
            select(Chapter)
            .options(selectinload(Chapter.versions))
            .where(Chapter.id == uuid.UUID(chapter_id))
        )
        chapter = result.scalar_one_or_none()
        if not chapter:
            raise NotFoundException("Chapter", chapter_id)
        return chapter

    async def list_chapters(
        self, novel_id: str, page: int = 1, page_size: int = 100, status: ChapterStatus | None = None
    ) -> tuple[list[Chapter], int]:
        query = select(Chapter).where(Chapter.novel_id == uuid.UUID(novel_id))
        count_query = select(func.count()).select_from(Chapter).where(Chapter.novel_id == uuid.UUID(novel_id))

        if status:
            query = query.where(Chapter.status == status)
            count_query = count_query.where(Chapter.status == status)

        total = (await self.db.execute(count_query)).scalar() or 0
        query = query.order_by(Chapter.chapter_number.asc()).offset((page - 1) * page_size).limit(page_size)
        result = await self.db.execute(query)
        chapters = list(result.scalars().all())
        return chapters, total

    async def update(self, chapter_id: str, data: ChapterUpdate) -> Chapter:
        chapter = (
            await self.db.execute(
                select(Chapter)
                .where(Chapter.id == uuid.UUID(chapter_id))
                .with_for_update()
            )
        ).scalar_one_or_none()
        if not chapter:
            raise NotFoundException("Chapter", chapter_id)
        update_data = data.model_dump(exclude_unset=True)

        # Every actual body edit gets an immutable version, including clearing
        # the body to an empty string.
        has_content_change = (
            "content" in update_data
            and update_data["content"] is not None
            and update_data["content"] != chapter.content
        )
        if has_content_change:
            content = update_data["content"]
            word_count = len(content)
            update_data["word_count"] = word_count

            # Save as new version
            new_version = chapter.current_version + 1
            version_record = ChapterVersion(
                novel_id=chapter.novel_id,
                chapter_id=chapter.id,
                version=new_version,
                content=content,
                word_count=word_count,
                generation_source="human_edit",
            )
            self.db.add(version_record)
            update_data["current_version"] = new_version
            update_data["status"] = ChapterStatus.reviewing

        for key, value in update_data.items():
            setattr(chapter, key, value)
        await self.db.flush()
        await self.db.refresh(chapter)
        if has_content_change:
            await self._update_novel_stats(str(chapter.novel_id))
        return chapter

    async def delete(self, chapter_id: str) -> None:
        chapter = await self.get_by_id(chapter_id)
        novel_id = str(chapter.novel_id)
        await self.db.delete(chapter)
        await self.db.flush()
        await self._update_novel_stats(novel_id)
        logger.info("chapter_deleted", chapter_id=chapter_id)

    async def reorder(self, novel_id: str, data: ChapterReorder) -> list[Chapter]:
        result = await self.db.execute(
            select(Chapter).where(Chapter.novel_id == uuid.UUID(novel_id)).order_by(Chapter.chapter_number)
        )
        chapters = list(result.scalars().all())
        chapter_map = {str(ch.id): ch for ch in chapters}

        for idx, ch_id in enumerate(data.chapter_ids, start=1):
            ch = chapter_map.get(str(ch_id))
            if ch:
                ch.chapter_number = idx

        await self.db.flush()
        return sorted(chapters, key=lambda c: c.chapter_number)

    async def get_versions(self, novel_id: str, chapter_id: str) -> list[ChapterVersion]:
        result = await self.db.execute(
            select(ChapterVersion)
            .where(
                ChapterVersion.novel_id == uuid.UUID(novel_id),
                ChapterVersion.chapter_id == uuid.UUID(chapter_id),
            )
            .order_by(ChapterVersion.version.desc())
        )
        return list(result.scalars().all())

    async def get_diff(
        self,
        novel_id: str,
        chapter_id: str,
        from_version: int,
        to_version: int,
    ) -> dict:
        result = await self.db.execute(
            select(ChapterVersion).where(
                ChapterVersion.novel_id == uuid.UUID(novel_id),
                ChapterVersion.chapter_id == uuid.UUID(chapter_id),
                ChapterVersion.version.in_([from_version, to_version]),
            )
        )
        versions = {v.version: v for v in result.scalars().all()}

        if from_version not in versions or to_version not in versions:
            raise ValidationException("One or both versions not found")

        from_text = versions[from_version].content.splitlines(keepends=True)
        to_text = versions[to_version].content.splitlines(keepends=True)

        diff_items = []
        for tag, i1, i2, j1, j2 in difflib.SequenceMatcher(None, from_text, to_text).get_opcodes():
            if tag == "equal":
                diff_items.append({"type": "equal", "text": "".join(from_text[i1:i2])})
            elif tag == "delete":
                diff_items.append({"type": "delete", "text": "".join(from_text[i1:i2])})
            elif tag == "insert":
                diff_items.append({"type": "insert", "text": "".join(to_text[j1:j2])})
            elif tag == "replace":
                diff_items.append({"type": "delete", "text": "".join(from_text[i1:i2])})
                diff_items.append({"type": "insert", "text": "".join(to_text[j1:j2])})

        return {"from_version": from_version, "to_version": to_version, "diff": diff_items}

    async def restore_version(
        self,
        novel_id: str,
        chapter_id: str,
        version: int,
    ) -> Chapter:
        novel_uuid = uuid.UUID(novel_id)
        chapter_uuid = uuid.UUID(chapter_id)
        snapshot = (
            await self.db.execute(
                select(ChapterVersion).where(
                    ChapterVersion.novel_id == novel_uuid,
                    ChapterVersion.chapter_id == chapter_uuid,
                    ChapterVersion.version == version,
                )
            )
        ).scalar_one_or_none()
        if not snapshot:
            raise NotFoundException("ChapterVersion", str(version))

        chapter = (
            await self.db.execute(
                select(Chapter)
                .where(Chapter.id == chapter_uuid, Chapter.novel_id == novel_uuid)
                .with_for_update()
            )
        ).scalar_one_or_none()
        if not chapter:
            raise NotFoundException("Chapter", chapter_id)

        new_version = chapter.current_version + 1
        self.db.add(
            ChapterVersion(
                novel_id=novel_uuid,
                chapter_id=chapter_uuid,
                version=new_version,
                content=snapshot.content,
                word_count=snapshot.word_count,
                generation_source="restored",
                critique_score=snapshot.critique_score,
                critique_notes=snapshot.critique_notes,
            )
        )
        chapter.content = snapshot.content
        chapter.word_count = snapshot.word_count
        chapter.current_version = new_version
        chapter.status = ChapterStatus.reviewing
        await self.db.flush()
        await self.db.refresh(chapter)
        await self._update_novel_stats(novel_id)
        return chapter

    # --- Annotations ---
    async def create_annotation(self, chapter_id: str, novel_id: str, user_id: str, data: AnnotationCreate) -> Annotation:
        annotation = Annotation(
            chapter_id=uuid.UUID(chapter_id),
            novel_id=uuid.UUID(novel_id),
            user_id=uuid.UUID(user_id),
            version=data.version,
            text_start=data.text_start,
            text_end=data.text_end,
            selected_text=data.selected_text,
            content=data.content,
            annotation_type=data.annotation_type,
        )
        self.db.add(annotation)
        await self.db.flush()
        await self.db.refresh(annotation)
        return annotation

    async def get_annotations(self, chapter_id: str, version: int | None = None) -> list[Annotation]:
        query = select(Annotation).where(Annotation.chapter_id == uuid.UUID(chapter_id))
        if version is not None:
            query = query.where(Annotation.version == version)
        result = await self.db.execute(query.order_by(Annotation.text_start))
        return list(result.scalars().all())

    async def delete_annotation(self, annotation_id: str) -> None:
        result = await self.db.execute(select(Annotation).where(Annotation.id == uuid.UUID(annotation_id)))
        annotation = result.scalar_one_or_none()
        if not annotation:
            raise NotFoundException("Annotation", annotation_id)
        await self.db.delete(annotation)
        await self.db.flush()

    async def _update_novel_stats(self, novel_id: str) -> None:
        from app.models.novel import Novel

        result = await self.db.execute(
            select(func.count(), func.coalesce(func.sum(Chapter.word_count), 0)).where(
                Chapter.novel_id == uuid.UUID(novel_id)
            )
        )
        count, total_words = result.one()
        novel_result = await self.db.execute(select(Novel).where(Novel.id == uuid.UUID(novel_id)))
        novel = novel_result.scalar_one_or_none()
        if novel:
            novel.chapter_count = count
            novel.total_word_count = total_words
            await self.db.flush()
