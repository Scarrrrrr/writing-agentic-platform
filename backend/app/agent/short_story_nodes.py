"""Agent node implementations for the short-story workflow.

Short stories differ from long novels: they are written in one shot, with no
chapter structure, no cross-chapter memory, and no entity-consistency tracking.
The flow is: design_story (blueprint) -> write_story (one-shot body) ->
critique_story <-> revise_story. This mirrors the lightweight, hand-driven
node style in ``app/agent/nodes/__init__.py`` rather than a real LangGraph runtime.
"""

import json

import structlog

from app.core.litellm_client import llm_client

logger = structlog.get_logger()


# Quality threshold below which the draft is routed back to `revise_story`.
DEFAULT_QUALITY_THRESHOLD = 0.80


async def design_story_node(
    premise: str,
    genre: str = "other",
    tone: str | None = None,
    target_word_count: int | None = None,
    custom_instructions: str | None = None,
    model: str | None = None,
) -> dict:
    """Turn a one-line premise into a structured short-story blueprint.

    Returns a dict matching ShortStoryDesignUpsert fields. Falls back to a
    minimal blueprint seeded from the premise on parse failure.
    """
    logger.info("node_design_story", genre=genre)

    messages = [
        {
            "role": "system",
            "content": (
                "你是一位短篇小说策划专家。短篇小说讲究单一立意、紧凑结构、强烈的情感冲击与出人意料的结局。"
                "请根据用户的创意点子，输出一份短篇故事设计蓝图 JSON，包含字段："
                "logline(一句话故事), theme(立意/主题), tone(情绪基调), central_conflict(核心冲突), "
                "protagonist(主角小传), setting(背景设定), "
                "structure(场景节拍数组，每项含 {\"beat\": str, \"summary\": str}，建议起承转合 3-5 段), "
                "ending(结局与反转), target_word_count(整数)。只输出 JSON，不要额外说明。"
            ),
        },
        {
            "role": "user",
            "content": (
                f"## 创意点子\n{premise}\n\n"
                f"## 题材\n{genre}\n\n"
                f"## 情绪基调\n{tone or '不限'}\n\n"
                f"## 目标字数\n{target_word_count or '由你建议'}\n\n"
                f"## 额外要求\n{custom_instructions or '无'}"
            ),
        },
    ]

    raw = await llm_client.completion(
        messages,
        model=model,
        temperature=0.7,
        max_tokens=2000,
        node_name="design_story",
    )
    return _parse_design(raw, premise, tone, target_word_count)


def _design_to_prompt(design: dict) -> str:
    """Render a blueprint dict into a writing brief for write/revise."""
    structure = design.get("structure")
    if isinstance(structure, list):
        beats = "\n".join(
            f"  {i + 1}. {b.get('beat', '')}：{b.get('summary', '')}" if isinstance(b, dict) else f"  - {b}"
            for i, b in enumerate(structure)
        )
    else:
        beats = json.dumps(structure, ensure_ascii=False) if structure else "（无）"

    return (
        f"一句话故事：{design.get('logline', '')}\n"
        f"立意主题：{design.get('theme', '')}\n"
        f"情绪基调：{design.get('tone', '')}\n"
        f"核心冲突：{design.get('central_conflict', '')}\n"
        f"主角：{design.get('protagonist', '')}\n"
        f"背景设定：{design.get('setting', '')}\n"
        f"场景节拍：\n{beats}\n"
        f"结局与反转：{design.get('ending', '')}\n"
        f"目标字数：{design.get('target_word_count') or '不限'}"
    )


def build_write_messages(design: dict, custom_instructions: str | None = None) -> list[dict]:
    """Messages for the one-shot write_story call (driven by the API streamer)."""
    return [
        {
            "role": "system",
            "content": (
                "你是一位擅长短篇小说的作家。请根据故事设计蓝图，一次性写出一篇结构完整、"
                "首尾呼应、情感凝练的短篇小说正文。短篇贵在精炼：开门见山，围绕单一冲突推进，"
                "结尾留有余味或反转。直接输出正文，不要输出标题以外的元信息。"
            ),
        },
        {
            "role": "user",
            "content": (
                f"## 故事设计蓝图\n{_design_to_prompt(design)}\n\n"
                f"## 额外要求\n{custom_instructions or '无'}"
            ),
        },
    ]


async def critique_story_node(design: dict, draft: str, model: str | None = None) -> dict:
    """Score the short story across theme / structure / prose / impact."""
    logger.info("node_critique_story")

    messages = [
        {
            "role": "system",
            "content": (
                "你是一位严格的短篇小说评审。请输出 JSON，包含字段："
                "overall_score, theme_score(立意), structure_score(结构), prose_score(文笔), "
                "impact_score(情感冲击), issues(数组), suggestions(数组)。分值 0-1。只输出 JSON。"
            ),
        },
        {
            "role": "user",
            "content": (
                f"## 设计蓝图\n{_design_to_prompt(design)}\n\n"
                f"## 正文\n{draft}"
            ),
        },
    ]

    raw = await llm_client.completion(
        messages,
        model=model,
        temperature=0.3,
        max_tokens=2000,
        node_name="critique_story",
    )
    return _parse_critique(raw)


async def revise_story_node(design: dict, draft: str, critique: dict, model: str | None = None) -> str:
    """Revise the short story body according to critique feedback."""
    logger.info("node_revise_story")

    issues = critique.get("issues") or []
    suggestions = critique.get("suggestions") or []

    messages = [
        {
            "role": "system",
            "content": "你是一位短篇小说修订专家。请针对评审问题精准修改，保持整体风格与篇幅，输出修订后的完整正文。",
        },
        {
            "role": "user",
            "content": (
                f"## 设计蓝图\n{_design_to_prompt(design)}\n\n"
                f"## 当前正文\n{draft}\n\n"
                f"## 问题\n{json.dumps(issues, ensure_ascii=False)}\n\n"
                f"## 修改建议\n{json.dumps(suggestions, ensure_ascii=False)}"
            ),
        },
    ]

    return await llm_client.completion(
        messages,
        model=model,
        temperature=0.6,
        max_tokens=12000,
        node_name="revise_story",
    )


def route_after_story_critique(critique: dict | None, revision_count: int, max_revisions: int = 2) -> str:
    """Return 'revise' or 'done' based on critique score and revision budget."""
    if not critique:
        return "done"
    score = critique.get("overall_score", 0)
    if score >= DEFAULT_QUALITY_THRESHOLD or revision_count >= max_revisions:
        return "done"
    return "revise"


def _parse_design(raw: str, premise: str, tone: str | None, target_word_count: int | None) -> dict:
    """Parse the blueprint JSON. Falls back to a premise-seeded minimal blueprint."""
    try:
        data = json.loads(raw)
        if not isinstance(data, dict):
            raise ValueError("not an object")
    except (json.JSONDecodeError, TypeError, ValueError):
        logger.warning("design_parse_failed", preview=raw[:120])
        return {
            "logline": premise,
            "theme": "",
            "tone": tone or "",
            "central_conflict": "",
            "protagonist": "",
            "setting": "",
            "structure": [],
            "ending": "",
            "target_word_count": target_word_count,
        }

    data.setdefault("logline", premise)
    data.setdefault("structure", [])
    if tone and not data.get("tone"):
        data["tone"] = tone
    if target_word_count and not data.get("target_word_count"):
        data["target_word_count"] = target_word_count
    return data


def _parse_critique(raw: str) -> dict:
    """Parse the critique JSON. Falls back to a passing score on parse failure."""
    try:
        data = json.loads(raw)
        if not isinstance(data, dict):
            raise ValueError("not an object")
    except (json.JSONDecodeError, TypeError, ValueError):
        logger.warning("story_critique_parse_failed", preview=raw[:120])
        return {
            "overall_score": DEFAULT_QUALITY_THRESHOLD,
            "theme_score": DEFAULT_QUALITY_THRESHOLD,
            "structure_score": DEFAULT_QUALITY_THRESHOLD,
            "prose_score": DEFAULT_QUALITY_THRESHOLD,
            "impact_score": DEFAULT_QUALITY_THRESHOLD,
            "issues": [],
            "suggestions": [],
        }

    data.setdefault("overall_score", DEFAULT_QUALITY_THRESHOLD)
    data.setdefault("issues", [])
    data.setdefault("suggestions", [])
    return data
