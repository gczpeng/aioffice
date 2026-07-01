"""统一 LLM 网关（方案 6.4）。

全平台唯一的 LLM 入口：包装 ``services/llm_client.py`` 的 ``LLMClient``，
在其上增加结构化输出 ``chat_json``（报销字段抽取、制度审查等需要严格 JSON 的场景）。
Agent 与新代码应通过本网关调用 LLM；旧代码（policy analyzer 等）可逐步迁移。
"""

import json
import re

from app.services.llm_client import LLMClient, LLMResponse

_JSON_FENCE_RE = re.compile(r"```(?:json)?\s*(\{.*?\}|\[.*?\])\s*```", re.DOTALL)
_JSON_OBJ_RE = re.compile(r"\{.*\}", re.DOTALL)

_JSON_SYSTEM_PROMPT = (
    "你是严格的结构化数据生成器。只输出一个合法 JSON 对象，"
    "不要输出任何解释、注释或 markdown 代码块标记。\n"
    "需要的字段结构：{schema}"
)


class LLMGateway:
    """LLMGateway = LLMClient + 结构化输出能力。"""

    def __init__(self, client: LLMClient = None):
        self.client = client or LLMClient()

    async def stream(self, messages, tools=None):
        """透传 LLMClient 的流式事件（thought/text/tool_call/done/error）。"""
        async for event in self.client.stream(messages, tools):
            yield event

    async def chat(self, messages, tools=None, timeout: float = 60.0) -> LLMResponse:
        """非流式调用。"""
        return await self.client.call(messages, tools, timeout)

    async def chat_json(
        self,
        messages: list,
        schema_hint: str = "",
        retries: int = 1,
        timeout: float = 60.0,
    ) -> dict:
        """调用 LLM 并返回严格 JSON 对象。

        通过系统提示约束输出 JSON；解析失败时尝试提取 ```json``` 代码块或首个
        ``{...}`` 片段；仍失败则按 ``retries`` 重试一次。最终失败抛 ``ValueError``。
        """
        msgs = [{"role": "system", "content": _JSON_SYSTEM_PROMPT.format(schema=schema_hint)}] + list(messages)
        last_err = None
        for _ in range(retries + 1):
            resp = await self.client.call(msgs, timeout=timeout)
            try:
                return _extract_json(resp.content)
            except ValueError as e:
                last_err = e
        raise ValueError(f"LLM 未返回可解析 JSON：{last_err}")


def _extract_json(text: str) -> dict:
    """从 LLM 输出中提取 JSON：直接解析 → 代码块 → 首个 {...}。"""
    if not text:
        raise ValueError("空响应")
    text = text.strip()
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        pass
    m = _JSON_FENCE_RE.search(text)
    if m:
        return json.loads(m.group(1))
    m = _JSON_OBJ_RE.search(text)
    if m:
        return json.loads(m.group(0))
    raise ValueError("未找到 JSON 片段")
