"""Account-level writing-style samples and analysis.

Style analysis calls the LLM, which is too slow to block a request, so it runs
as a detached background job. The ``StyleProfile`` row doubles as the task
record: ``trigger_analysis`` flips it to ``processing`` and returns, then
``run_style_analysis`` writes the fingerprint and lands on ``completed`` or
``failed``. The client polls the profile to follow along.
"""

import uuid
from datetime import datetime, timezone

import structlog
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.agent.style_nodes import analyze_style_node
from app.config import settings
from app.core.exceptions import NotFoundException, ValidationException
from app.core.litellm_client import UsageCollector
from app.models.style import AnalysisStatus, StyleProfile, StyleSample, StyleSampleType
from app.schemas.style import StyleSampleCreate
from app.services.usage_service import record_usage_batch

logger = structlog.get_logger()

# Analysis needs enough material to generalise from; below this a "fingerprint"
# would just describe one passage.
MIN_SAMPLES_FOR_ANALYSIS = 3

# How much of each sample to keep as a few-shot excerpt.
FEW_SHOT_CHARS = 200
MAX_FEW_SHOT_EXAMPLES = 3


def enum_value(value: object) -> str:
    """Return the plain string for an enum-typed column.

    These columns are declared ``Mapped[SomeEnum]`` but stored as ``String``,
    so a freshly assigned attribute is an enum while one loaded from the DB is
    already a ``str``. Accessing ``.value`` blindly breaks on the loaded case.
    """
    return getattr(value, "value", value)


class StyleService:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def create_sample(self, user_id: str, data: StyleSampleCreate, file_name: str | None = None) -> StyleSample:
        word_count = len(data.content)
        sample = StyleSample(
            user_id=uuid.UUID(user_id),
            title=data.title,
            content=data.content,
            sample_type=data.sample_type,
            word_count=word_count,
            file_name=file_name,
        )
        self.db.add(sample)

        # Update or create style profile
        profile = await self._get_or_create_profile(user_id)
        profile.sample_count += 1

        await self.db.flush()
        await self.db.refresh(sample)
        logger.info("style_sample_created", sample_id=str(sample.id))
        return sample

    async def list_samples(self, user_id: str) -> list[StyleSample]:
        result = await self.db.execute(
            select(StyleSample)
            .where(StyleSample.user_id == uuid.UUID(user_id))
            .order_by(StyleSample.created_at.desc())
        )
        return list(result.scalars().all())

    async def delete_sample(self, user_id: str, sample_id: str) -> None:
        result = await self.db.execute(select(StyleSample).where(StyleSample.id == uuid.UUID(sample_id)))
        sample = result.scalar_one_or_none()
        if not sample:
            raise NotFoundException("StyleSample", sample_id)

        await self.db.delete(sample)

        # Update profile sample count
        profile = await self._get_or_create_profile(user_id)
        profile.sample_count = max(0, profile.sample_count - 1)

        await self.db.flush()
        logger.info("style_sample_deleted", sample_id=sample_id)

    async def trigger_analysis(self, user_id: str) -> StyleProfile:
        """Mark the profile as analysing. The caller schedules the actual work."""
        samples = await self.list_samples(user_id)
        if len(samples) < MIN_SAMPLES_FOR_ANALYSIS:
            raise ValidationException(
                f"At least {MIN_SAMPLES_FOR_ANALYSIS} style samples are required for analysis"
            )

        profile = await self._get_or_create_profile(user_id)
        profile.analysis_status = AnalysisStatus.processing
        profile.error_message = None

        await self.db.flush()
        await self.db.refresh(profile)
        logger.info("style_analysis_started", user_id=user_id, samples=len(samples))
        return profile

    async def get_profile(self, user_id: str) -> StyleProfile:
        result = await self.db.execute(
            select(StyleProfile).where(StyleProfile.user_id == uuid.UUID(user_id))
        )
        profile = result.scalar_one_or_none()
        if not profile:
            raise NotFoundException("StyleProfile", user_id)
        return profile

    async def _get_or_create_profile(self, user_id: str) -> StyleProfile:
        result = await self.db.execute(
            select(StyleProfile).where(StyleProfile.user_id == uuid.UUID(user_id))
        )
        profile = result.scalar_one_or_none()
        if not profile:
            profile = StyleProfile(
                user_id=uuid.UUID(user_id),
                analysis_status=AnalysisStatus.pending,
            )
            self.db.add(profile)
            await self.db.flush()
        return profile


async def run_style_analysis(user_id: str, model: str | None = None) -> None:
    """Detached background job: analyse the user's samples and store the result.

    Opens its own DB session (the request's session is already closed by the
    time this runs). Any failure is recorded on the profile as ``failed`` so the
    UI can show why, rather than leaving it stuck on ``processing``.
    """
    from app.database import async_session_factory

    async with async_session_factory() as db:
        service = StyleService(db)
        result = await db.execute(
            select(StyleProfile).where(StyleProfile.user_id == uuid.UUID(user_id))
        )
        profile = result.scalar_one_or_none()
        if not profile:
            logger.warning("style_profile_missing", user_id=user_id)
            return

        # Collect usage around the whole attempt so a failed analysis still
        # accounts for the tokens it burned.
        with UsageCollector() as usage:
            try:
                samples = await service.list_samples(user_id)
                fingerprint = await analyze_style_node(
                    [
                        {"title": s.title, "content": s.content, "type": enum_value(s.sample_type)}
                        for s in samples
                    ],
                    model=model,
                )

                profile.style_fingerprint = fingerprint
                # Few-shot examples are excerpts of the author's real prose, not
                # model output — the point is to show the model how *they* write.
                profile.few_shot_examples = [
                    {"text": s.content[:FEW_SHOT_CHARS], "type": enum_value(s.sample_type)}
                    for s in samples[:MAX_FEW_SHOT_EXAMPLES]
                ]
                profile.sample_count = len(samples)
                profile.analysis_metadata = {
                    "model": model or settings.LITELLM_DEFAULT_MODEL,
                    "analyzed_at": datetime.now(timezone.utc).isoformat(),
                    "sample_count": len(samples),
                    "total_chars": sum(len(s.content) for s in samples),
                }
                profile.analysis_status = AnalysisStatus.completed
                profile.error_message = None
                await db.commit()
                logger.info("style_analysis_completed", user_id=user_id, samples=len(samples))
            except Exception as e:  # noqa: BLE001 - record any failure on the profile
                # Nothing was written before the LLM call, so the row is still
                # clean and attached — just mark it failed.
                profile.analysis_status = AnalysisStatus.failed
                profile.error_message = str(e)[:2000]
                await db.commit()
                logger.error("style_analysis_failed", user_id=user_id, error=str(e))

        # Account-level flow: no novel to attribute the spend to.
        await record_usage_batch(usage.records, novel_id=None)
