import uuid

import structlog
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import NotFoundException, ValidationException
from app.models.style import AnalysisStatus, StyleProfile, StyleSample, StyleSampleType
from app.schemas.style import StyleSampleCreate

logger = structlog.get_logger()


class StyleService:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def create_sample(self, novel_id: str, data: StyleSampleCreate, file_name: str | None = None) -> StyleSample:
        word_count = len(data.content)
        sample = StyleSample(
            novel_id=uuid.UUID(novel_id),
            title=data.title,
            content=data.content,
            sample_type=data.sample_type,
            word_count=word_count,
            file_name=file_name,
        )
        self.db.add(sample)

        # Update or create style profile
        profile = await self._get_or_create_profile(novel_id)
        profile.sample_count += 1

        await self.db.flush()
        await self.db.refresh(sample)
        logger.info("style_sample_created", sample_id=str(sample.id))
        return sample

    async def list_samples(self, novel_id: str) -> list[StyleSample]:
        result = await self.db.execute(
            select(StyleSample)
            .where(StyleSample.novel_id == uuid.UUID(novel_id))
            .order_by(StyleSample.created_at.desc())
        )
        return list(result.scalars().all())

    async def delete_sample(self, sample_id: str) -> None:
        result = await self.db.execute(select(StyleSample).where(StyleSample.id == uuid.UUID(sample_id)))
        sample = result.scalar_one_or_none()
        if not sample:
            raise NotFoundException("StyleSample", sample_id)

        novel_id = str(sample.novel_id)
        await self.db.delete(sample)

        # Update profile sample count
        profile = await self._get_or_create_profile(novel_id)
        profile.sample_count = max(0, profile.sample_count - 1)

        await self.db.flush()
        logger.info("style_sample_deleted", sample_id=sample_id)

    async def trigger_analysis(self, novel_id: str) -> StyleProfile:
        """Trigger style analysis (MVP: mock analysis)."""
        samples = await self.list_samples(novel_id)
        if len(samples) < 3:
            raise ValidationException("At least 3 style samples are required for analysis")

        profile = await self._get_or_create_profile(novel_id)
        profile.analysis_status = AnalysisStatus.processing

        # MVP: Mock analysis result
        profile.analysis_status = AnalysisStatus.completed
        profile.style_fingerprint = {
            "avg_sentence_length": 18.5,
            "avg_paragraph_length": 120,
            "vocabulary_richness": 0.72,
            "dialogue_ratio": 0.35,
            "description_ratio": 0.25,
            "narrative_perspective": "third_person_limited",
            "tone": ["沉稳", "紧张", "偶尔幽默"],
            "rhetoric_preferences": {
                "metaphor_freq": "medium",
                "simile_freq": "low",
                "personification_freq": "high",
            },
            "top_keywords": ["星辰", "深渊", "寂静", "光"],
            "pacing": "moderate_with_bursts",
        }
        profile.few_shot_examples = [
            {"text": s.content[:200], "type": s.sample_type.value} for s in samples[:3]
        ]

        await self.db.flush()
        await self.db.refresh(profile)
        logger.info("style_analysis_completed", novel_id=novel_id)
        return profile

    async def get_profile(self, novel_id: str) -> StyleProfile:
        result = await self.db.execute(
            select(StyleProfile).where(StyleProfile.novel_id == uuid.UUID(novel_id))
        )
        profile = result.scalar_one_or_none()
        if not profile:
            raise NotFoundException("StyleProfile", novel_id)
        return profile

    async def _get_or_create_profile(self, novel_id: str) -> StyleProfile:
        result = await self.db.execute(
            select(StyleProfile).where(StyleProfile.novel_id == uuid.UUID(novel_id))
        )
        profile = result.scalar_one_or_none()
        if not profile:
            profile = StyleProfile(
                novel_id=uuid.UUID(novel_id),
                analysis_status=AnalysisStatus.pending,
            )
            self.db.add(profile)
            await self.db.flush()
        return profile
