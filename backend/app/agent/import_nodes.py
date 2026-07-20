"""Agent node for importing an existing manuscript.

Given a full (or partial) manuscript pasted by the user, ask the LLM to extract
the structured context needed to bootstrap a novel project: genre, blurb, tone,
characters and world settings. The result is *not* persisted here — it is
returned for the user to review and edit before creating the project.
"""

import json

import structlog

from app.core.litellm_client import llm_client
from app.models.character import CharacterRole
from app.models.novel import NovelGenre
from app.models.world_setting import WorldSettingCategory

logger = structlog.get_logger()

# Cap how much text we hand to the LLM. Very long manuscripts blow the context
# window and the token budget; the opening chapters carry enough signal to infer
# genre, protagonist and world. Sampled from the head of the manuscript.
MAX_ANALYSIS_CHARS = 40000

_VALID_GENRES = {g.value for g in NovelGenre}
_VALID_ROLES = {r.value for r in CharacterRole}
_VALID_CATEGORIES = {c.value for c in WorldSettingCategory}


def _excerpt(content: str) -> str:
    """Return a bounded excerpt for analysis."""
    if len(content) <= MAX_ANALYSIS_CHARS:
        return content
    return content[:MAX_ANALYSIS_CHARS]


async def analyze_manuscript_node(content: str, model: str | None = None) -> dict:
    """Extract structured project context from a manuscript.

    Returns a dict shaped like ``NovelAnalysis``. Falls back to a minimal,
    schema-valid result on parse failure so the import flow never hard-crashes.
    """
    logger.info("node_analyze_manuscript", chars=len(content))

    genres = ", ".join(sorted(_VALID_GENRES))
    roles = ", ".join(sorted(_VALID_ROLES))
    categories = ", ".join(sorted(_VALID_CATEGORIES))

    messages = [
        {
            "role": "system",
            "content": (
                "你是一位资深的小说编辑与文本分析专家。用户会提供一段小说正文（可能是节选），"
                "请你通读后提炼出用于建立创作项目的结构化上下文，只输出一个 JSON 对象，不要额外说明。字段如下：\n"
                "title(推断的作品标题，若无法判断则给一个贴切的临时标题), "
                f"genre(题材，必须从这些值中选一个：{genres}), "
                "description(一句话简介，40 字以内), "
                "synopsis(剧情概要，150 字以内), "
                "tone(整体情绪基调，如“冷峻、悬疑”), "
                "themes(主题关键词字符串数组), "
                f"characters(人物数组，每项 {{\"name\": 姓名, \"role\": 角色定位（{roles}）, "
                "\"description\": 一句话人物定位, \"appearance\": 外貌（可空）, "
                "\"personality\": 性格（可空）, \"background\": 背景（可空）}}), "
                f"world_settings(世界观设定数组，每项 {{\"category\": 分类（{categories}）, "
                "\"title\": 设定名, \"content\": 设定说明}}), "
                "global_instructions(基于该文风格提炼出的、可复用于续写的全局创作指令)。\n"
                "人物最多提取 8 个主要角色，世界观最多 6 条。只输出 JSON。"
            ),
        },
        {
            "role": "user",
            "content": f"## 小说正文\n{_excerpt(content)}",
        },
    ]

    raw = await llm_client.completion(
        messages,
        model=model,
        temperature=0.3,
        max_tokens=3000,
        node_name="analyze_manuscript",
    )
    return _parse_analysis(raw)


def _coerce_enum(value: object, valid: set[str], default: str) -> str:
    if isinstance(value, str) and value in valid:
        return value
    return default


def _parse_analysis(raw: str) -> dict:
    """Parse the analysis JSON, normalising enums and clamping list sizes."""
    try:
        data = json.loads(raw)
        if not isinstance(data, dict):
            raise ValueError("not an object")
    except (json.JSONDecodeError, TypeError, ValueError):
        logger.warning("manuscript_analysis_parse_failed", preview=raw[:120])
        return {
            "title": "导入的作品",
            "genre": NovelGenre.other.value,
            "description": "",
            "synopsis": "",
            "tone": "",
            "themes": [],
            "characters": [],
            "world_settings": [],
            "global_instructions": "",
        }

    characters = []
    for c in (data.get("characters") or [])[:8]:
        if not isinstance(c, dict) or not c.get("name"):
            continue
        characters.append(
            {
                "name": str(c.get("name"))[:100],
                "role": _coerce_enum(c.get("role"), _VALID_ROLES, CharacterRole.supporting.value),
                "description": str(c.get("description") or c.get("name")),
                "appearance": c.get("appearance") or None,
                "personality": c.get("personality") or None,
                "background": c.get("background") or None,
            }
        )

    world_settings = []
    for w in (data.get("world_settings") or [])[:6]:
        if not isinstance(w, dict) or not w.get("title") or not w.get("content"):
            continue
        world_settings.append(
            {
                "category": _coerce_enum(
                    w.get("category"), _VALID_CATEGORIES, WorldSettingCategory.other.value
                ),
                "title": str(w.get("title"))[:200],
                "content": str(w.get("content")),
            }
        )

    themes = data.get("themes")
    if not isinstance(themes, list):
        themes = []

    return {
        "title": str(data.get("title") or "导入的作品")[:200],
        "genre": _coerce_enum(data.get("genre"), _VALID_GENRES, NovelGenre.other.value),
        "description": str(data.get("description") or "")[:2000],
        "synopsis": str(data.get("synopsis") or ""),
        "tone": str(data.get("tone") or ""),
        "themes": [str(t) for t in themes],
        "characters": characters,
        "world_settings": world_settings,
        "global_instructions": str(data.get("global_instructions") or ""),
    }
