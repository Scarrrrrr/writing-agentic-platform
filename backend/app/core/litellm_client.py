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
