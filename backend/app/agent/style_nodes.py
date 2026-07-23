"""Agent node for analysing a user's writing style.

Given the style samples the user uploaded, ask the LLM to distil a structured
"style fingerprint" — sentence rhythm, narrative perspective, tone, rhetoric
habits — that can later be fed into generation prompts.

The node only produces the *fingerprint*. Few-shot examples are sliced from the
user's real samples by the caller and are never LLM-generated: they exist to
show the model actual prose from this author, so inventing them would defeat
the purpose.
"""

import json

import structlog

from app.core.litellm_client import llm_client

logger = structlog.get_logger()

# Cap how much sample text we hand to the LLM. Style is legible from a bounded
# excerpt, and the budget is shared across every sample so that a single very
# long sample cannot crowd the others out of the analysis.
MAX_ANALYSIS_CHARS = 30000
MIN_CHARS_PER_SAMPLE = 1000

_VALID_PERSPECTIVES = {
    "first_person",
    "second_person",
    "third_person_limited",
    "third_person_omniscient",
    "mixed",
}
_VALID_FREQ = {"low", "medium", "high"}
_RHETORIC_KEYS = ("metaphor_freq", "simile_freq", "personification_freq")


def _build_corpus(samples: list[dict]) -> str:
    """Join samples into one bounded corpus, giving each an equal budget."""
    if not samples:
        return ""
    per_sample = max(MIN_CHARS_PER_SAMPLE, MAX_ANALYSIS_CHARS // len(samples))
    blocks = []
    for i, s in enumerate(samples, 1):
        title = (s.get("title") or f"样本 {i}").strip()
        content = (s.get("content") or "")[:per_sample]
        blocks.append(f"### {title}\n{content}")
    return "\n\n".join(blocks)[:MAX_ANALYSIS_CHARS]


async def analyze_style_node(samples: list[dict], model: str | None = None) -> dict:
    """Derive a style fingerprint from the user's writing samples.

    Raises ``ValueError`` if the model's reply cannot be parsed as a fingerprint,
    so the caller can mark the analysis failed rather than storing an empty
    result under a ``completed`` status.
    """
    logger.info("node_analyze_style", samples=len(samples))

    perspectives = ", ".join(sorted(_VALID_PERSPECTIVES))

    messages = [
        {
            "role": "system",
            "content": (
                "你是一位资深的文学风格分析专家。用户会提供若干段他自己的写作样本，"
                "请你通读后提炼出这位作者的写作风格指纹，只输出一个 JSON 对象，不要额外说明。字段如下：\n"
                "avg_sentence_length(平均句长，按汉字字数估算的数字), "
                "avg_paragraph_length(平均段落长度，按汉字字数估算的数字), "
                "vocabulary_richness(词汇丰富度，0 到 1 之间的小数), "
                "dialogue_ratio(对话占比，0 到 1 之间的小数), "
                "description_ratio(描写占比，0 到 1 之间的小数), "
                f"narrative_perspective(主要叙事视角，必须从这些值中选一个：{perspectives}), "
                "tone(情绪基调关键词字符串数组，3 到 5 个), "
                "rhetoric_preferences(修辞偏好对象，包含 metaphor_freq/simile_freq/personification_freq "
                "三个键，取值均为 low、medium 或 high), "
                "top_keywords(最能代表该作者的高频词或意象字符串数组，4 到 8 个), "
                "pacing(叙事节奏的简短描述，如“舒缓铺陈”“张弛交替”), "
                "overall_summary(对该作者文风的整体点评，80 字以内)。\n"
                "所有判断都必须基于样本实际文本，不要套用通用模板。只输出 JSON。"
            ),
        },
        {
            "role": "user",
            "content": f"## 写作样本\n{_build_corpus(samples)}",
        },
    ]

    raw = await llm_client.completion(
        messages,
        model=model,
        temperature=0.3,
        max_tokens=1500,
        node_name="analyze_style",
    )
    return _parse_fingerprint(raw)


def _extract_json(raw: str) -> str:
    """Pull the JSON object out of a reply that may be fenced or prefaced."""
    text = (raw or "").strip()
    if text.startswith("```"):
        # ```json\n{...}\n``` -> drop the fence lines
        text = text.split("\n", 1)[-1] if "\n" in text else text
        if text.rstrip().endswith("```"):
            text = text.rstrip()[: -len("```")]
    start, end = text.find("{"), text.rfind("}")
    if start != -1 and end > start:
        return text[start : end + 1]
    return text


def _num(value: object, lo: float, hi: float) -> float | None:
    """Coerce to a number inside [lo, hi]; None when unusable."""
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        try:
            value = float(str(value).strip())
        except (TypeError, ValueError):
            return None
    clamped = max(lo, min(hi, float(value)))
    return round(clamped, 4)


def _str_list(value: object, limit: int) -> list[str]:
    if not isinstance(value, list):
        return []
    return [str(v).strip() for v in value[:limit] if str(v).strip()]


def _parse_fingerprint(raw: str) -> dict:
    """Parse and normalise the fingerprint JSON, dropping unusable fields."""
    try:
        data = json.loads(_extract_json(raw))
        if not isinstance(data, dict):
            raise ValueError("not an object")
    except (json.JSONDecodeError, TypeError, ValueError) as e:
        logger.warning("style_analysis_parse_failed", preview=(raw or "")[:120])
        raise ValueError(f"无法解析文风分析结果：{e}") from e

    fingerprint: dict = {}

    sentence = _num(data.get("avg_sentence_length"), 1, 200)
    if sentence is not None:
        fingerprint["avg_sentence_length"] = sentence
    paragraph = _num(data.get("avg_paragraph_length"), 1, 5000)
    if paragraph is not None:
        fingerprint["avg_paragraph_length"] = paragraph
    for key in ("vocabulary_richness", "dialogue_ratio", "description_ratio"):
        ratio = _num(data.get(key), 0, 1)
        if ratio is not None:
            fingerprint[key] = ratio

    perspective = data.get("narrative_perspective")
    if isinstance(perspective, str) and perspective in _VALID_PERSPECTIVES:
        fingerprint["narrative_perspective"] = perspective

    tone = _str_list(data.get("tone"), 5)
    if tone:
        fingerprint["tone"] = tone
    keywords = _str_list(data.get("top_keywords"), 8)
    if keywords:
        fingerprint["top_keywords"] = keywords

    rhetoric = data.get("rhetoric_preferences")
    if isinstance(rhetoric, dict):
        cleaned = {
            k: rhetoric[k]
            for k in _RHETORIC_KEYS
            if isinstance(rhetoric.get(k), str) and rhetoric[k] in _VALID_FREQ
        }
        if cleaned:
            fingerprint["rhetoric_preferences"] = cleaned

    for key in ("pacing", "overall_summary"):
        value = data.get(key)
        if isinstance(value, str) and value.strip():
            fingerprint[key] = value.strip()

    if not fingerprint:
        raise ValueError("文风分析结果为空，未能提取到任何有效指标")
    return fingerprint
