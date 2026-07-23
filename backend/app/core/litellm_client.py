"""LiteLLM client wrapper with mock mode support."""

import asyncio
import contextvars
import time
from collections.abc import AsyncGenerator
from dataclasses import dataclass

import structlog

from app.config import settings

logger = structlog.get_logger()


@dataclass
class MockToken:
    """Mock token for streaming in mock mode."""
    text: str


@dataclass
class LLMCallUsage:
    """Token accounting for a single LLM call, collected via the active sink."""
    node_name: str
    model: str
    prompt_tokens: int
    completion_tokens: int
    total_tokens: int
    cost_usd: float
    latency_ms: int


# Active usage sink for the current async context. Orchestration layers open a
# `UsageCollector()` around a pipeline; every `llm_client` call inside that
# context appends its usage here, so call sites need no signature changes and
# nodes never touch the DB. `None` means "nobody is collecting" (usage dropped).
_usage_sink: contextvars.ContextVar[list[LLMCallUsage] | None] = contextvars.ContextVar(
    "llm_usage_sink", default=None
)


class UsageCollector:
    """Context manager that captures every LLM call's usage within its scope.

    Usage::

        with UsageCollector() as usage:
            ...run pipeline that calls llm_client...
        await record_usage_batch(usage.records, novel_id=..., task_id=...)
    """

    def __enter__(self) -> "UsageCollector":
        self._records: list[LLMCallUsage] = []
        self._token = _usage_sink.set(self._records)
        return self

    def __exit__(self, *exc) -> None:
        _usage_sink.reset(self._token)

    @property
    def records(self) -> list[LLMCallUsage]:
        return self._records


def _rough_tokens(text: str) -> int:
    """Cheap token estimate for mock mode (mixed CN/EN ≈ 3 chars/token)."""
    return max(0, round(len(text or "") / 3))


def _estimate_cost(model: str, prompt_tokens: int, completion_tokens: int) -> float:
    """Best-effort USD cost from litellm's price map; 0.0 for unknown models."""
    if not prompt_tokens and not completion_tokens:
        return 0.0
    try:
        import litellm
        prompt_cost, completion_cost = litellm.cost_per_token(
            model=model,
            prompt_tokens=prompt_tokens,
            completion_tokens=completion_tokens,
        )
        return float((prompt_cost or 0.0) + (completion_cost or 0.0))
    except Exception:  # noqa: BLE001 - pricing is best-effort, never fatal
        return 0.0


def _estimate_prompt_tokens(model: str, messages: list[dict]) -> int:
    """Fallback prompt-token count when a provider omits streaming usage."""
    try:
        import litellm
        return int(litellm.token_counter(model=model, messages=messages))
    except Exception:  # noqa: BLE001
        return _rough_tokens("".join(str(m.get("content", "")) for m in messages))


def _emit_usage(
    node_name: str,
    model: str,
    prompt_tokens: int,
    completion_tokens: int,
    total_tokens: int,
    cost_usd: float,
    start: float,
) -> None:
    """Append one call's usage to the active sink, if any."""
    sink = _usage_sink.get()
    if sink is None:
        return
    sink.append(
        LLMCallUsage(
            node_name=node_name,
            model=model,
            prompt_tokens=prompt_tokens,
            completion_tokens=completion_tokens,
            total_tokens=total_tokens or (prompt_tokens + completion_tokens),
            cost_usd=cost_usd,
            latency_ms=int((time.perf_counter() - start) * 1000),
        )
    )


def _record_mock_usage(
    node_name: str, model: str, messages: list[dict], content: str, start: float
) -> None:
    prompt = _rough_tokens("".join(str(m.get("content", "")) for m in messages))
    completion = _rough_tokens(content)
    _emit_usage(node_name, model, prompt, completion, prompt + completion, 0.0, start)


MOCK_RESPONSES = {
    "expand_outline": (
        "## 场景一：开场\n\n"
        "地点：城市中心广场。时间：黄昏。\n"
        "主角独自站在广场中央，回忆着过去发生的事情。\n\n"
        "## 场景二：冲突\n\n"
        "一个神秘人物出现，带来了一个改变命运的消息。\n"
        "对话中透露出主角隐藏已久的秘密。\n\n"
        "## 场景三：转折\n\n"
        "主角做出关键决定，踏上未知的旅程。\n"
    ),
    "write_draft": (
        "夕阳将城市染成了血红色，广场上只剩下他一个人的影子。\n\n"
        "林远航站在广场中央的喷泉旁，手指无意识地摩挲着左臂上的机械接口。"
        "三年了，自从半人马座战役之后，他再也没有回到过这里。\n\n"
        "\"你果然会来。\"\n\n"
        "一个低沉的声音从身后传来。他没有回头，因为他认得这个声音——苏晨曦。\n\n"
        "\"消息收到了？\"她走到他身边，目光投向远方的天际线。\n\n"
        "\"收到了。\"他顿了顿，\"但我没想到是你送来的。\"\n\n"
        "苏晨曦从口袋里掏出一个拇指大小的存储芯片：\"这里面是星际探索计划的最新坐标。"
        "联合舰队需要你，远航。\"\n\n"
        "他接过芯片，感受到金属外壳传来的微凉触感。"
        "这个小小的芯片里，可能承载着人类最后的希望。\n\n"
        "\"我需要时间想想。\"\n\n"
        "\"我们没有多少时间了。\"苏晨曦的声音很平静，但眼神中藏着无法掩饰的焦急。\n\n"
        "风吹过广场，带来了远处工地机械运转的声响。"
        "林远航深吸一口气，将芯片放入了口袋。\n\n"
        "\"给我二十四小时。\"\n"
    ),
    "critique_style": '{"overall_score": 0.82, "style_score": 0.80, "consistency_score": 0.85, "pacing_score": 0.80, "issues": [], "suggestions": ["可以增加更多环境描写"]}',
    "revise": (
        "夕阳的余晖将整座城市染成血红，广场静得只剩风声与他自己的呼吸。\n\n"
        "林远航独自伫立在喷泉旁，指尖反复抚过左臂上的机械接口。"
        "自半人马座战役结束已三年，他从未敢再踏足这里。\n\n"
        "\"你果然来了。\"\n\n"
        "苏晨曦的声音低沉而克制。他没回头——这道嗓音，他在梦里也认得。\n\n"
        "她递来一枚拇指大小的存储芯片：\"星际探索计划的最新坐标。联合舰队需要你，远航。\"\n\n"
        "金属外壳的微凉触感顺着指尖渗入掌心。\n\n"
        "\"给我二十四小时。\"\n"
    ),
    "entity_check": (
        '[{"type": "character", "name": "林远航", "role": "main", "context": "广场上的男主角"},'
        ' {"type": "character", "name": "苏晨曦", "role": "main", "context": "送来坐标的女性"},'
        ' {"type": "location", "name": "城市中心广场", "role": "minor", "context": "故事发生地"}]'
    ),
    "update_memory": (
        "本章在城市中心广场的黄昏时刻展开。林远航与苏晨曦重逢，"
        "后者将星际探索计划的最新坐标交予他，邀请其重返联合舰队。"
        "林远航请求二十四小时考虑，伏笔：他对半人马座战役的隐情。"
    ),
    "design_story": (
        '{"logline": "一位钟表匠在女儿病逝当天，修好了那只停摆多年的旧座钟，却发现时间开始倒流。",'
        ' "theme": "在无法挽回的失去面前，人如何与时间和解。",'
        ' "tone": "克制、温情、淡淡的忧伤",'
        ' "central_conflict": "主角想用倒流的时间救回女儿，却发现每一次回溯都要付出更沉重的代价。",'
        ' "protagonist": "老钟表匠沈澜，沉默寡言，半生与齿轮为伴，妻子早逝，女儿是他唯一的牵挂。",'
        ' "setting": "一座老城里逼仄的钟表铺，墙上挂满停摆与走动的钟，滴答声交织。",'
        ' "structure": ['
        '{"beat": "起", "summary": "女儿病逝当天，沈澜机械地修好停摆多年的旧座钟。"},'
        ' {"beat": "承", "summary": "钟声响起的瞬间，他发现铺子里的时间开始倒流，女儿短暂复生。"},'
        ' {"beat": "转", "summary": "每一次回溯都让他失去一段更早的记忆，连女儿的脸都开始模糊。"},'
        ' {"beat": "合", "summary": "他最终让座钟停摆，选择带着完整的记忆，与失去和解。"}],'
        ' "ending": "钟声归于沉寂，沈澜在滴答声里轻声道别——留住回忆，胜过留住时间。",'
        ' "target_word_count": 4000}'
    ),
    "write_story": (
        "座钟停摆了七年，今天，沈澜终于把它修好了。\n\n"
        "也是在今天，他的女儿沈知微，停止了呼吸。\n\n"
        "铺子里挂满了钟，长短不一的滴答声日夜不息，唯独墙角那只祖传的老座钟沉默如墓碑。"
        "他用了一整个下午，把最后一枚锈住的齿轮归位。当指针重新颤动起来时，黄铜钟摆划开凝滞的空气，"
        "发出第一声沉缓的钟鸣。\n\n"
        "就在那一刻，墙上所有的指针，齐齐地，倒着走了起来。\n\n"
        "沈澜怔住了。窗外熄灭的路灯重新亮起，飘落的梧桐叶逆着风回到枝头。"
        "他几乎是踉跄着冲进里屋——病床上，那张苍白的小脸，睫毛轻轻动了一下。\n\n"
        "\"爸……\"\n\n"
        "他这辈子修好过上千只钟，却从不知道，原来时间也能被修好。\n\n"
        "可他很快就明白了代价。每让钟摆多倒回一刻，他脑海里就有一段记忆被齿轮碾碎——"
        "知微学步时摔进他怀里的重量，她第一次唤他爸爸的声音，渐渐都模糊成一片空白。"
        "到最后，他甚至想不起女儿的眉眼。\n\n"
        "沈澜的手停在钟摆上。他终于懂了：有些东西，留住了时间，就留不住人。\n\n"
        "他伸出布满老茧的手，轻轻按住了那枚黄铜钟摆。\n\n"
        "滴答声，一声声慢了下来，慢了下来，归于沉寂。\n\n"
        "\"知微，\"他望着空荡荡的里屋，轻声说，\"爸记得你。一直记得。\"\n\n"
        "铺子里千百只钟重新正着走起来，像什么都不曾发生。只有他知道，他用一段倒流的时间，"
        "换回了一整座关于女儿的、完整的记忆。\n"
    ),
    "critique_story": (
        '{"overall_score": 0.86, "theme_score": 0.88, "structure_score": 0.85, '
        '"prose_score": 0.84, "impact_score": 0.87, "issues": [], '
        '"suggestions": ["可在“转”的部分再补一处具体的失忆细节，强化代价的痛感。"]}'
    ),
    "revise_story": (
        "座钟停摆了七年，今天，沈澜终于把它修好了。\n\n"
        "也是在今天，他的女儿沈知微，停止了呼吸。\n\n"
        "铺子里挂满了钟，长短不一的滴答声日夜不息，唯独墙角那只祖传的老座钟沉默如墓碑。"
        "他用了一整个下午，把最后一枚锈住的齿轮归位。指针重新颤动，黄铜钟摆划开凝滞的空气，"
        "发出第一声沉缓的钟鸣——墙上所有指针，齐齐倒着走了起来。\n\n"
        "窗外熄灭的路灯重新亮起，飘落的梧桐叶逆风回到枝头。他踉跄冲进里屋，"
        "病床上那张苍白的小脸，睫毛轻轻动了一下。\n\n"
        "\"爸……\"\n\n"
        "他修好过上千只钟，却不知时间也能被修好。可代价随之而来：每倒回一刻，"
        "就有一段记忆被齿轮碾碎——她学步时摔进他怀里的重量，她系错的鞋带，她说“爸爸别走”时发颤的尾音，"
        "渐渐都成了空白。到最后，他连女儿的眉眼都想不起来了。\n\n"
        "沈澜的手停在钟摆上。他终于懂了：留住了时间，就留不住人。\n\n"
        "他伸出布满老茧的手，轻轻按住那枚黄铜钟摆。滴答声慢了下来，归于沉寂。\n\n"
        "\"知微，\"他望着空荡荡的里屋，轻声说，\"爸记得你。一直记得。\"\n\n"
        "千百只钟重新正着走起来，像什么都不曾发生。只有他知道，他用一段倒流的时间，"
        "换回了一整座关于女儿的、完整的记忆。\n"
    ),
    "analyze_style": (
        '{"avg_sentence_length": 18.5,'
        ' "avg_paragraph_length": 120,'
        ' "vocabulary_richness": 0.72,'
        ' "dialogue_ratio": 0.35,'
        ' "description_ratio": 0.25,'
        ' "narrative_perspective": "third_person_limited",'
        ' "tone": ["沉稳", "紧张", "偶尔幽默"],'
        ' "rhetoric_preferences": {"metaphor_freq": "medium", "simile_freq": "low",'
        ' "personification_freq": "high"},'
        ' "top_keywords": ["星辰", "深渊", "寂静", "光"],'
        ' "pacing": "张弛交替，长句铺陈后以短句收束",'
        ' "overall_summary": "笔调沉稳克制，善用意象与拟人，对话精炼，'
        '在铺陈与收束之间形成明显的呼吸感。"}'
    ),
    "analyze_manuscript": (
        '{"title": "深渊回声",'
        ' "genre": "sci_fi",'
        ' "description": "一名记忆潜航员在废弃空间站追查一段被抹除的往事。",'
        ' "synopsis": "半人马座战役结束后，退役潜航员林远航受托潜入一座废弃空间站的数据废墟，'
        '打捞一段被系统刻意抹除的记忆。随着回溯层层深入，他发现被抹除的不只是别人的秘密，'
        '还有他自己不愿面对的过去。",'
        ' "tone": "冷峻、悬疑、带着孤独的余韵",'
        ' "themes": ["记忆与真相", "身份认同", "战争创伤"],'
        ' "characters": ['
        '{"name": "林远航", "role": "protagonist", "description": "退役记忆潜航员，沉默而执拗。",'
        ' "appearance": "左臂装有机械接口，眼神疲惫。", "personality": "冷静、自我封闭、重情义。",'
        ' "background": "半人马座战役幸存者，因一次任务失去搭档。"},'
        ' {"name": "苏晨曦", "role": "supporting", "description": "联合舰队情报官，任务的委托者。",'
        ' "appearance": "干练短发，总是一身制服。", "personality": "果决、克制，藏着焦虑。",'
        ' "background": "与林远航在旧日任务中并肩作战。"}],'
        ' "world_settings": ['
        '{"category": "technology", "title": "记忆潜航技术",'
        ' "content": "通过神经接口潜入他人或系统残留的记忆数据，可读取、重构乃至篡改记忆片段。"},'
        ' {"category": "history", "title": "半人马座战役",'
        ' "content": "人类与殖民舰队之间的关键战役，战后大量记忆数据被列为机密封存。"}],'
        ' "global_instructions": "第三人称有限视角，冷峻克制的笔调，重视环境与心理描写，'
        '悬念层层递进，避免直白说明设定。"}'
    ),
    "default": "这是一段 Mock LLM 生成的示例文本。在实际环境中，这里会返回真实的 AI 生成内容。",
}


class LiteLLMClient:
    """Unified LLM client with mock mode for development."""

    def __init__(self):
        self.mock_mode = settings.MOCK_LLM
        self.default_model = settings.LITELLM_DEFAULT_MODEL

    async def completion(
        self,
        messages: list[dict],
        model: str | None = None,
        temperature: float = 0.7,
        max_tokens: int = 8000,
        node_name: str = "default",
    ) -> str:
        """Non-streaming completion call."""
        used_model = model or self.default_model
        start = time.perf_counter()

        if self.mock_mode:
            logger.info("mock_llm_call", node=node_name, model=used_model)
            await asyncio.sleep(0.5)  # Simulate latency
            content = MOCK_RESPONSES.get(node_name, MOCK_RESPONSES["default"])
            _record_mock_usage(node_name, used_model, messages, content, start)
            return content

        # Real LLM call via litellm
        import litellm
        response = await litellm.acompletion(
            model=used_model,
            messages=messages,
            temperature=temperature,
            max_tokens=max_tokens,
        )
        content = response.choices[0].message.content or ""

        usage = getattr(response, "usage", None)
        prompt_tokens = int(getattr(usage, "prompt_tokens", 0) or 0)
        completion_tokens = int(getattr(usage, "completion_tokens", 0) or 0)
        total_tokens = int(getattr(usage, "total_tokens", 0) or 0)
        _emit_usage(
            node_name,
            used_model,
            prompt_tokens,
            completion_tokens,
            total_tokens,
            _estimate_cost(used_model, prompt_tokens, completion_tokens),
            start,
        )
        return content

    async def acompletion_stream(
        self,
        messages: list[dict],
        model: str | None = None,
        temperature: float = 0.7,
        max_tokens: int = 8000,
        node_name: str = "default",
    ) -> AsyncGenerator[str, None]:
        """Streaming completion call."""
        used_model = model or self.default_model
        start = time.perf_counter()

        if self.mock_mode:
            logger.info("mock_llm_stream", node=node_name, model=used_model)
            content = MOCK_RESPONSES.get(node_name, MOCK_RESPONSES["default"])
            # Simulate streaming character by character
            for char in content:
                yield char
                await asyncio.sleep(0.02)
            _record_mock_usage(node_name, used_model, messages, content, start)
            return

        # Real LLM streaming. `include_usage` asks the provider to append a
        # trailing usage-only chunk (empty choices) after the content stream.
        import litellm
        response = await litellm.acompletion(
            model=used_model,
            messages=messages,
            temperature=temperature,
            max_tokens=max_tokens,
            stream=True,
            stream_options={"include_usage": True},
        )
        prompt_tokens = completion_tokens = total_tokens = 0
        parts: list[str] = []
        async for chunk in response:
            chunk_usage = getattr(chunk, "usage", None)
            if chunk_usage is not None:
                prompt_tokens = int(getattr(chunk_usage, "prompt_tokens", 0) or 0)
                completion_tokens = int(getattr(chunk_usage, "completion_tokens", 0) or 0)
                total_tokens = int(getattr(chunk_usage, "total_tokens", 0) or 0)
            if chunk.choices:
                token = chunk.choices[0].delta.content or ""
                if token:
                    parts.append(token)
                    yield token

        # Providers that ignore `include_usage` leave us with no counts; fall
        # back to estimating from the prompt and the streamed output.
        if not prompt_tokens and not completion_tokens:
            prompt_tokens = _estimate_prompt_tokens(used_model, messages)
            completion_tokens = _rough_tokens("".join(parts))
        _emit_usage(
            node_name,
            used_model,
            prompt_tokens,
            completion_tokens,
            total_tokens,
            _estimate_cost(used_model, prompt_tokens, completion_tokens),
            start,
        )


# Global singleton
llm_client = LiteLLMClient()
