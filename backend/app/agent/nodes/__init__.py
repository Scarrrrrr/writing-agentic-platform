"""Agent node implementations for the novel writing workflow (MVP with Mock LLM)."""

import structlog

from app.agent.state import NovelWritingState
from app.core.litellm_client import llm_client

logger = structlog.get_logger()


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
