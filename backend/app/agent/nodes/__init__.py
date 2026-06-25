"""Agent node implementations for the novel writing workflow (MVP with Mock LLM)."""

import json

import structlog

from app.agent.state import NovelWritingState
from app.core.litellm_client import llm_client

logger = structlog.get_logger()


# Quality threshold below which the draft is routed back to `revise`.
DEFAULT_QUALITY_THRESHOLD = 0.80


async def load_context_node(state: NovelWritingState) -> dict:
    """Load context data needed for generation.

    In production, this would load from DB:
    - Novel global instructions & style profile
    - Chapter outline
    - Previous chapter summaries (short-term memory)
    - RAG-retrieved knowledge
    - Few-shot style examples

    MVP: Returns mock context.
    """
    logger.info("node_load_context", task_id=state.get("task_id"))
    return {
        "chapter_outline": state.get("chapter_outline", "章节大纲（Mock）"),
        "novel_global_instructions": state.get("novel_global_instructions", ""),
        "style_guide": "保持与前文一致的文风，使用第三人称叙事。",
        "style_fingerprint": None,
        "few_shot_examples": [],
        "memory_context": {"prev_chapter_summary": "前文概要（Mock）"},
        "relevant_knowledge": [],
    }


async def expand_outline_node(state: NovelWritingState) -> dict:
    """Expand chapter outline into detailed scene-level outline.

    MVP: Uses mock LLM response.
    """
    logger.info("node_expand_outline", task_id=state.get("task_id"))

    messages = [
        {"role": "system", "content": "你是一位资深小说策划专家，请将章节大纲扩展为详细的场景级细纲。"},
        {"role": "user", "content": f"章节大纲：{state.get('chapter_outline', '')}\n前情：{state.get('memory_context', {}).get('prev_chapter_summary', '')}"},
    ]

    expanded = await llm_client.completion(messages, node_name="expand_outline")
    return {"expanded_outline": expanded}


async def write_draft_node(state: NovelWritingState) -> dict:
    """Write the chapter draft based on expanded outline.

    MVP: Uses mock LLM streaming response.
    """
    logger.info("node_write_draft", task_id=state.get("task_id"))

    messages = [
        {"role": "system", "content": "你是一位专业小说作家，请根据细纲撰写正文。"},
        {"role": "user", "content": f"细纲：{state.get('expanded_outline', '')}"},
    ]

    # Non-streaming for node execution (streaming is handled at API level)
    draft = await llm_client.completion(
        messages,
        temperature=state.get("temperature", 0.7),
        max_tokens=state.get("max_tokens", 8000),
        node_name="write_draft",
    )

    return {
        "draft": draft,
        "draft_version": state.get("draft_version", 0) + 1,
        "word_count": len(draft),
    }


async def critique_style_node(state: NovelWritingState) -> dict:
    """Score the draft across style / consistency / pacing dimensions.

    Returns a CritiqueResult dict matching the spec. Falls back to a neutral
    passing score if the LLM response cannot be parsed as JSON.
    """
    logger.info("node_critique_style", task_id=state.get("task_id"))

    fingerprint = state.get("style_fingerprint") or {}
    messages = [
        {
            "role": "system",
            "content": (
                "你是一位严格的小说质量审查专家。请输出 JSON，包含字段："
                "overall_score, style_score, consistency_score, pacing_score, issues, suggestions。"
            ),
        },
        {
            "role": "user",
            "content": (
                f"## 草稿\n{state.get('draft', '')}\n\n"
                f"## 细纲\n{state.get('expanded_outline', '')}\n\n"
                f"## 文风指纹\n{json.dumps(fingerprint, ensure_ascii=False)}"
            ),
        },
    ]

    raw = await llm_client.completion(
        messages,
        model=state.get("model"),
        temperature=0.3,
        max_tokens=2000,
        node_name="critique_style",
    )

    critique = _parse_critique(raw)
    return {"critique": critique}


async def revise_node(state: NovelWritingState) -> dict:
    """Revise the draft according to critique feedback.

    Increments `revision_count` and replaces `draft` with the revised text.
    """
    logger.info(
        "node_revise",
        task_id=state.get("task_id"),
        revision_count=state.get("revision_count", 0),
    )

    critique = state.get("critique") or {}
    issues = critique.get("issues") or []
    suggestions = critique.get("suggestions") or []

    messages = [
        {
            "role": "system",
            "content": "你是一位小说修订专家。请只针对审查问题进行精准修改，保持未受影响段落不变。",
        },
        {
            "role": "user",
            "content": (
                f"## 当前草稿\n{state.get('draft', '')}\n\n"
                f"## 问题列表\n{json.dumps(issues, ensure_ascii=False)}\n\n"
                f"## 修改建议\n{json.dumps(suggestions, ensure_ascii=False)}\n\n"
                f"请输出修订后的完整正文。"
            ),
        },
    ]

    revised = await llm_client.completion(
        messages,
        model=state.get("model"),
        temperature=0.5,
        max_tokens=state.get("max_tokens", 8000),
        node_name="revise",
    )

    return {
        "draft": revised,
        "draft_version": state.get("draft_version", 0) + 1,
        "revision_count": state.get("revision_count", 0) + 1,
        "word_count": len(revised),
    }


async def entity_check_node(state: NovelWritingState) -> dict:
    """Detect characters/locations in the draft and flag conflicts with known entities."""
    logger.info("node_entity_check", task_id=state.get("task_id"))

    memory = state.get("memory_context") or {}
    known_characters = memory.get("known_characters") or []
    known_locations = memory.get("known_locations") or []

    messages = [
        {
            "role": "system",
            "content": (
                "你是一位小说设定校对员。请从正文中抽取角色和地点实体，输出 JSON 数组，"
                '每项含 {"type": "character"|"location", "name": str, "role": "main"|"minor", "context": str}。'
            ),
        },
        {
            "role": "user",
            "content": (
                f"## 正文\n{state.get('draft', '')}\n\n"
                f"## 已知角色\n{json.dumps(known_characters, ensure_ascii=False)}\n\n"
                f"## 已知地点\n{json.dumps(known_locations, ensure_ascii=False)}"
            ),
        },
    ]

    raw = await llm_client.completion(
        messages,
        model=state.get("model"),
        temperature=0.2,
        max_tokens=1500,
        node_name="entity_check",
    )

    entities = _parse_entities(raw)
    conflicts = _detect_entity_conflicts(entities, known_characters, known_locations)

    return {
        "detected_entities": entities,
        "entity_conflicts": conflicts,
    }


async def update_memory_node(state: NovelWritingState) -> dict:
    """Summarize the chapter and record long-term memory artifacts.

    MVP: produces a summary string via the LLM; actual vector-store writes will
    be added once the embedding service is wired up.
    """
    logger.info("node_update_memory", task_id=state.get("task_id"))

    messages = [
        {
            "role": "system",
            "content": "你是一位小说编辑，请用 200 字以内为以下章节生成结构化摘要。",
        },
        {"role": "user", "content": state.get("draft", "")},
    ]

    summary = await llm_client.completion(
        messages,
        model=state.get("model"),
        temperature=0.3,
        max_tokens=400,
        node_name="update_memory",
    )

    memory_context = dict(state.get("memory_context") or {})
    memory_context["latest_chapter_summary"] = summary

    return {"memory_context": memory_context}


async def save_version_node(state: NovelWritingState) -> dict:
    """Save the final draft as a new chapter version.

    MVP: Returns the final content. Actual DB save is handled by GenerationService.
    """
    logger.info("node_save_version", task_id=state.get("task_id"))

    return {
        "final_content": state.get("draft", ""),
        "word_count": len(state.get("draft", "")),
        "token_usage": state.get("token_usage", {}),
    }


def _parse_critique(raw: str) -> dict:
    """Parse the critique JSON. Falls back to a passing score on parse failure."""
    try:
        data = json.loads(raw)
    except (json.JSONDecodeError, TypeError):
        logger.warning("critique_parse_failed", preview=raw[:120])
        return {
            "overall_score": DEFAULT_QUALITY_THRESHOLD,
            "style_score": DEFAULT_QUALITY_THRESHOLD,
            "consistency_score": DEFAULT_QUALITY_THRESHOLD,
            "pacing_score": DEFAULT_QUALITY_THRESHOLD,
            "issues": [],
            "suggestions": [],
        }

    data.setdefault("overall_score", DEFAULT_QUALITY_THRESHOLD)
    data.setdefault("issues", [])
    data.setdefault("suggestions", [])
    return data


def _parse_entities(raw: str) -> list[dict]:
    try:
        data = json.loads(raw)
    except (json.JSONDecodeError, TypeError):
        logger.warning("entity_parse_failed", preview=raw[:120])
        return []
    return data if isinstance(data, list) else []


def _detect_entity_conflicts(
    entities: list[dict],
    known_characters: list[dict],
    known_locations: list[dict],
) -> list[dict]:
    known_char_names = {c.get("name") for c in known_characters if c.get("name")}
    known_loc_names = {l.get("name") for l in known_locations if l.get("name")}
    conflicts: list[dict] = []
    for entity in entities:
        name = entity.get("name")
        if not name:
            continue
        if entity.get("type") == "character" and entity.get("role") == "main" and name not in known_char_names:
            conflicts.append({
                "type": "unknown_character",
                "entity": name,
                "suggestion": "该主要角色不在已知角色列表中，请确认是否为新角色或拼写错误。",
            })
        elif entity.get("type") == "location" and name not in known_loc_names:
            conflicts.append({
                "type": "unknown_location",
                "entity": name,
                "suggestion": "该地点未在世界设定中找到，建议补录。",
            })
    return conflicts
