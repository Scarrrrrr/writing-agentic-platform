"""LiteLLM client wrapper with mock mode support."""

import asyncio
from collections.abc import AsyncGenerator
from dataclasses import dataclass

import structlog

from app.config import settings

logger = structlog.get_logger()


@dataclass
class MockToken:
    """Mock token for streaming in mock mode."""
    text: str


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
        if self.mock_mode:
            logger.info("mock_llm_call", node=node_name, model=model or self.default_model)
            await asyncio.sleep(0.5)  # Simulate latency
            return MOCK_RESPONSES.get(node_name, MOCK_RESPONSES["default"])

        # Real LLM call via litellm
        import litellm
        response = await litellm.acompletion(
            model=model or self.default_model,
            messages=messages,
            temperature=temperature,
            max_tokens=max_tokens,
        )
        return response.choices[0].message.content or ""

    async def acompletion_stream(
        self,
        messages: list[dict],
        model: str | None = None,
        temperature: float = 0.7,
        max_tokens: int = 8000,
        node_name: str = "default",
    ) -> AsyncGenerator[str, None]:
        """Streaming completion call."""
        if self.mock_mode:
            logger.info("mock_llm_stream", node=node_name, model=model or self.default_model)
            content = MOCK_RESPONSES.get(node_name, MOCK_RESPONSES["default"])
            # Simulate streaming character by character
            for char in content:
                yield char
                await asyncio.sleep(0.02)
            return

        # Real LLM streaming
        import litellm
        response = await litellm.acompletion(
            model=model or self.default_model,
            messages=messages,
            temperature=temperature,
            max_tokens=max_tokens,
            stream=True,
        )
        async for chunk in response:
            token = chunk.choices[0].delta.content or ""
            if token:
                yield token


# Global singleton
llm_client = LiteLLMClient()
