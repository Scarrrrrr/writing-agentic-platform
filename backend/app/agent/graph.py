"""LangGraph workflow definition for the novel writing agent (simplified MVP version)."""

import structlog

from app.agent.state import NovelWritingState
from app.agent.nodes import (
    DEFAULT_QUALITY_THRESHOLD,
    critique_style_node,
    entity_check_node,
    expand_outline_node,
    load_context_node,
    revise_node,
    save_version_node,
    update_memory_node,
    write_draft_node,
)

logger = structlog.get_logger()


def route_after_critique(state: NovelWritingState) -> str:
    """Route after critique: revise the draft or proceed to entity_check.

    Returns the next node name. Falls through to entity_check when no
    critique result is present (defensive — should not happen in the
    intended pipeline).
    """
    critique = state.get("critique")
    revision_count = state.get("revision_count", 0)
    max_revisions = state.get("max_revisions", 3)

    if not critique:
        return "entity_check"

    score = critique.get("overall_score", 0)
    if score >= DEFAULT_QUALITY_THRESHOLD or revision_count >= max_revisions:
        return "entity_check"

    return "revise"


def build_novel_writing_graph():
    """Build the simplified MVP novel writing graph.

    Mirrors the spec graph but without the real LangGraph runtime. The actual
    streaming pipeline lives in `app.api.v1.generation._run_generation`; this
    structure exists so node references and routing stay in one place.

    Production swap-in (LangGraph):
        from langgraph.graph import StateGraph, START, END
        graph = StateGraph(NovelWritingState)
        for name, fn in NODES.items():
            graph.add_node(name, fn)
        graph.add_edge(START, "load_context")
        graph.add_edge("load_context", "expand_outline")
        graph.add_edge("expand_outline", END)  # interrupt before write_draft
        graph.add_edge("write_draft", "critique_style")
        graph.add_conditional_edges("critique_style", route_after_critique,
            {"revise": "revise", "entity_check": "entity_check"})
        graph.add_edge("revise", "critique_style")
        graph.add_edge("entity_check", "update_memory")
        graph.add_edge("update_memory", "save_version")
        graph.add_edge("save_version", END)
        return graph.compile(checkpointer=..., interrupt_before=["write_draft"])
    """
    return {
        "nodes": {
            "load_context": load_context_node,
            "expand_outline": expand_outline_node,
            "write_draft": write_draft_node,
            "critique_style": critique_style_node,
            "revise": revise_node,
            "entity_check": entity_check_node,
            "update_memory": update_memory_node,
            "save_version": save_version_node,
        },
        "edges": [
            ("load_context", "expand_outline"),
            ("expand_outline", "write_draft"),
            ("write_draft", "critique_style"),
            ("critique_style", route_after_critique),
            ("revise", "critique_style"),
            ("entity_check", "update_memory"),
            ("update_memory", "save_version"),
        ],
        "interrupt_before": ["write_draft"],
    }


# Pre-built graph instance
novel_writing_graph = build_novel_writing_graph()
