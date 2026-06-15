import uuid

import structlog
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import NotFoundException
from app.models.outline import Outline, OutlineVersion
from app.schemas.outline import OutlineUpsert

logger = structlog.get_logger()


class OutlineService:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def upsert(self, novel_id: str, data: OutlineUpsert) -> Outline:
        result = await self.db.execute(
            select(Outline).where(Outline.novel_id == uuid.UUID(novel_id))
        )
        outline = result.scalar_one_or_none()

        # Use nodes as structure if provided, otherwise fall back to structure field
        structure = data.nodes if data.nodes is not None else data.structure
        title = data.title or "未命名大纲"

        if outline:
            # Save current version before updating
            version_record = OutlineVersion(
                outline_id=outline.id,
                version=outline.version,
                content=outline.content or "",
                structure=outline.structure,
            )
            self.db.add(version_record)

            outline.title = title
            outline.content = data.content
            outline.structure = structure
            outline.version += 1
        else:
            outline = Outline(
                novel_id=uuid.UUID(novel_id),
                title=title,
                content=data.content,
                structure=structure,
                version=1,
            )
            self.db.add(outline)

        await self.db.flush()
        await self.db.refresh(outline)
        logger.info("outline_upserted", novel_id=novel_id, version=outline.version)
        return outline

    async def get(self, novel_id: str) -> Outline:
        result = await self.db.execute(
            select(Outline).where(Outline.novel_id == uuid.UUID(novel_id))
        )
        outline = result.scalar_one_or_none()
        if not outline:
            raise NotFoundException("Outline", novel_id)
        return outline

    async def import_content(self, novel_id: str, content: str, title: str = "导入大纲") -> Outline:
        """Import outline from markdown/text content."""
        # Simple parsing: split by headings for structure
        structure = self._parse_markdown_structure(content)
        data = OutlineUpsert(title=title, content=content, structure=structure)
        return await self.upsert(novel_id, data)

    async def get_versions(self, novel_id: str, page: int = 1, page_size: int = 10) -> list[OutlineVersion]:
        result = await self.db.execute(select(Outline).where(Outline.novel_id == uuid.UUID(novel_id)))
        outline = result.scalar_one_or_none()
        if not outline:
            return []

        version_result = await self.db.execute(
            select(OutlineVersion)
            .where(OutlineVersion.outline_id == outline.id)
            .order_by(OutlineVersion.version.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
        return list(version_result.scalars().all())

    def _parse_markdown_structure(self, content: str) -> list[dict]:
        """Parse markdown content into a tree structure."""
        nodes: list[dict] = []
        current_id = 0
        for line in content.split("\n"):
            stripped = line.strip()
            if not stripped:
                continue
            level = 0
            if stripped.startswith("### "):
                level = 3
            elif stripped.startswith("## "):
                level = 2
            elif stripped.startswith("# "):
                level = 1

            if level > 0:
                current_id += 1
                title = stripped.lstrip("#").strip()
                node: dict = {"id": f"section-{current_id}", "title": title, "level": level, "children": []}

                if level == 1 or not nodes:
                    nodes.append(node)
                elif level == 2:
                    # Find parent level 1
                    parent = next((n for n in reversed(nodes) if n.get("level", 0) == 1), None)
                    if parent:
                        parent.setdefault("children", []).append(node)
                    else:
                        nodes.append(node)
                elif level == 3:
                    # Find parent level 2 in the last level 1's children
                    last_l1 = nodes[-1] if nodes else None
                    if last_l1 and last_l1.get("children"):
                        last_l2 = last_l1["children"][-1]
                        last_l2.setdefault("children", []).append(node)
                    else:
                        nodes.append(node)

        return nodes
