"""Novel Writing Agent State definition for LangGraph workflow."""

from typing import Any, TypedDict


class NovelWritingState(TypedDict, total=False):
    """State for the novel writing agent graph."""

    # === Identifiers ===
    novel_id: str
    chapter_id: str
    task_id: str
    user_id: str

    # === Input data ===
    chapter_outline: str
    novel_global_instructions: str
    style_guide: str
    style_fingerprint: dict | None
    few_shot_examples: list[str]

    # === Context memory ===
    memory_context: dict
    relevant_knowledge: list[dict]

    # === Generation intermediate ===
    expanded_outline: str
    draft: str
    draft_version: int
    critique: dict | None
    revision_count: int

    # === User interaction ===
    human_feedback: str
    human_action: str | None  # approve / reject / modify
    custom_instructions: str

    # === Entity tracking ===
    detected_entities: list[dict]
    entity_conflicts: list[dict]

    # === Control params ===
    model: str
    temperature: float
    max_tokens: int
    max_revisions: int

    # === Messages ===
    messages: list[dict]

    # === Output ===
    final_content: str
    word_count: int
    token_usage: dict
