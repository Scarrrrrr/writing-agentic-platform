"""LangGraph workflow definition for the novel writing agent (simplified MVP version)."""

import structlog

from app.agent.state import NovelWritingState
from app.agent.nodes import (
    load_context_node,
    expand_outline_node,
    write_draft_node,
    save_version_node,
)

logger = structlog.get_logger()


def route_after_critique(state: NovelWritingState) -> str:
    """Route after critique: revise or proceed to entity check."""
    critique = state.get("critique")
    revision_count = state.get("revision_count", 0)
    max_revisions = state.get("max_revisions", 3)

    if not critique:
        return "save_version"

    if critique.get("overall_score", 0) >= 0.80 or revision_count >= max_revisions:
        return "save_version"

    return "write_draft"  # revise


def build_novel_writing_graph():
    """Build the simplified MVP novel writing graph.

    This is a simplified version without LangGraph dependency for MVP.
    The actual generation pipeline is handled by the generation API
    using the streaming manager and mock LLM client.

    For production, replace with:
        from langgraph.graph import StateGraph, START, END
        graph = StateGraph(NovelWritingState)
        graph.add_node("load_context", load_context_node)
        graph.add_node("expand_outline", expand_outline_node)
        graph.add_node("write_draft", write_draft_node)
        graph.add_node("save_version", save_version_node)
        graph.add_edge(START, "load_context")
        graph.add_edge("load_context", "expand_outline")
        graph.add_edge("expand_outline", "write_draft")
        graph.add_edge("write_draft", "save_version")
        graph.add_edge("save_version", END)
        return graph.compile()
    """
    # MVP: Return a simple pipeline of node functions
    return {
        "nodes": {
            "load_context": load_context_node,
            "expand_outline": expand_outline_node,
            "write_draft": write_draft_node,
            "save_version": save_version_node,
        },
        "edges": [
            ("load_context", "expand_outline"),
            ("expand_outline", "write_draft"),
            ("write_draft", "save_version"),
        ],
    }


# Pre-built graph instance
novel_writing_graph = build_novel_writing_graph()
