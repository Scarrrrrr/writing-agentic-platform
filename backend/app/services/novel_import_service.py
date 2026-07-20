"""Bootstrap a novel project from an imported manuscript.

Flow: the API first calls :meth:`analyze` (no DB writes) to extract structured
context for the user to review, then :meth:`create_from_import` to persist the
confirmed project in a single transaction — novel + characters + world settings,
plus the original manuscript stored per the length rule below:

* < ``CHAPTER_SPLIT_THRESHOLD`` chars: kept as a metadata excerpt on the novel.
* >= threshold: split into chapters and written to the ``chapters`` table.
"""

import re
import uuid
from datetime import datetime, timezone

import structlog
from sqlalchemy.ext.asyncio import AsyncSession

from app.agent.import_nodes import analyze_manuscript_node
from app.models.chapter import Chapter, ChapterStatus, ChapterVersion, GenerationSource
from app.models.character import Character
from app.models.novel import Novel, NovelStatus, WorkType
from app.models.world_setting import WorldSetting
from app.schemas.novel import NovelImportRequest

logger = structlog.get_logger()

# Manuscripts at or above this length are split into chapters; shorter ones are
# kept as a metadata excerpt. Matches the product rule (~20k chars = 中长篇).
CHAPTER_SPLIT_THRESHOLD = 20000

# Target chapter size when a manuscript has no detectable chapter headings.
_FALLBACK_CHAPTER_SIZE = 4000

# Common Chinese / English chapter heading markers, e.g. "第一章"、"第12回"、"Chapter 3".
_HEADING_RE = re.compile(
    r"^\s*(?:第\s*[0-9一二三四五六七八九十百千零两]+\s*[章回节卷]|Chapter\s+\d+|CHAPTER\s+\d+)\b.*$",
    re.MULTILINE,
)


class NovelImportService:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def analyze(self, content: str, model: str | None = None) -> dict:
        """Extract structured context from the manuscript (no persistence)."""
        return await analyze_manuscript_node(content, model=model)

    async def create_from_import(self, user_id: str, data: NovelImportRequest) -> Novel:
        source = data.source_content
        novel = Novel(
            user_id=uuid.UUID(user_id),
            title=data.title,
            work_type=WorkType.long,
            genre=data.genre,
            description=data.description,
            global_instructions=data.global_instructions,
            status=NovelStatus.drafting,
            metadata_={
                "imported": True,
                "imported_at": datetime.now(timezone.utc).isoformat(),
                "source_char_count": len(source),
            },
        )
        self.db.add(novel)
        await self.db.flush()

        for c in data.characters:
            self.db.add(
                Character(
                    novel_id=novel.id,
                    name=c.name,
                    role=c.role,
                    description=c.description or c.name,
                    appearance=c.appearance,
                    personality=c.personality,
                    background=c.background,
                )
            )

        for w in data.world_settings:
            self.db.add(
                WorldSetting(
                    novel_id=novel.id,
                    category=w.category,
                    title=w.title,
                    content=w.content,
                )
            )

        if len(source) >= CHAPTER_SPLIT_THRESHOLD:
            self._create_chapters(novel, source)
        else:
            # Short manuscript: keep the full text as a metadata excerpt.
            novel.metadata_ = {**novel.metadata_, "imported_source": source}

        await self.db.flush()
        await self.db.refresh(novel)
        logger.info(
            "novel_imported",
            novel_id=str(novel.id),
            chapters=novel.chapter_count,
            chars=len(source),
        )
        return novel

    def _create_chapters(self, novel: Novel, source: str) -> None:
        """Split ``source`` into chapters and attach them to ``novel``."""
        segments = self._split_into_chapters(source)
        total_words = 0
        for i, (title, body) in enumerate(segments, start=1):
            word_count = len(body)
            total_words += word_count
            chapter = Chapter(
                novel_id=novel.id,
                chapter_number=i,
                title=title or f"第{i}章",
                content=body,
                word_count=word_count,
                current_version=1,
                status=ChapterStatus.approved,
            )
            chapter.versions.append(
                ChapterVersion(
                    version=1,
                    content=body,
                    word_count=word_count,
                    generation_source=GenerationSource.human_edit,
                )
            )
            self.db.add(chapter)

        novel.chapter_count = len(segments)
        novel.total_word_count = total_words

    @staticmethod
    def _split_into_chapters(source: str) -> list[tuple[str, str]]:
        """Return a list of (title, body) tuples.

        Prefers splitting on chapter headings; if none are found, falls back to
        fixed-size chunks broken at paragraph boundaries.
        """
        matches = list(_HEADING_RE.finditer(source))
        if matches:
            segments: list[tuple[str, str]] = []
            # Any text before the first heading becomes a "序" chapter.
            preface = source[: matches[0].start()].strip()
            if preface:
                segments.append(("序", preface))
            for idx, m in enumerate(matches):
                title = m.group(0).strip()
                start = m.end()
                end = matches[idx + 1].start() if idx + 1 < len(matches) else len(source)
                body = source[start:end].strip()
                if body:
                    segments.append((title, body))
            if segments:
                return segments

        return NovelImportService._chunk_by_size(source)

    @staticmethod
    def _chunk_by_size(source: str) -> list[tuple[str, str]]:
        """Fallback splitter: group paragraphs into ~fixed-size chapters."""
        paragraphs = [p for p in re.split(r"\n\s*\n", source) if p.strip()]
        segments: list[tuple[str, str]] = []
        buf: list[str] = []
        size = 0
        for para in paragraphs:
            buf.append(para)
            size += len(para)
            if size >= _FALLBACK_CHAPTER_SIZE:
                idx = len(segments) + 1
                segments.append((f"第{idx}章", "\n\n".join(buf).strip()))
                buf, size = [], 0
        if buf:
            idx = len(segments) + 1
            segments.append((f"第{idx}章", "\n\n".join(buf).strip()))
        return segments or [("第1章", source.strip())]
