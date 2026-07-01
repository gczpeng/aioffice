"""
Unified LLM Client — single entry point for all LLM interactions.

Supports:
  - Streaming and non-streaming calls
  - Multi-message conversation history
  - OpenAI-compatible tool/function calling
  - Automatic proxy handling
"""

import os
import json
import asyncio
import httpx
from typing import AsyncGenerator


API_KEY = os.getenv("DEEPSEEK_API_KEY")
BASE_URL = os.getenv("DEEPSEEK_BASE_URL", "https://api.deepseek.com")
MODEL = os.getenv("DEEPSEEK_MODEL", "deepseek-chat")


def _get_proxy():
    http_proxy = os.environ.get("HTTPS_PROXY") or os.environ.get("HTTP_PROXY")
    return http_proxy or None


class LLMEvent:
    __slots__ = ("type", "content", "data")

    def __init__(self, type: str, content: str = "", data: dict = None):
        self.type = type
        self.content = content
        self.data = data or {}

    def __repr__(self):
        return f"LLMEvent({self.type}, {self.content[:50]!r})"


class LLMResponse:
    __slots__ = ("content", "tool_calls")

    def __init__(self, content: str = "", tool_calls: list = None):
        self.content = content
        self.tool_calls = tool_calls or []


class ToolCall:
    __slots__ = ("id", "name", "arguments")

    def __init__(self, id: str, name: str, arguments: str):
        self.id = id
        self.name = name
        self.arguments = arguments

    @property
    def args_dict(self) -> dict:
        return json.loads(self.arguments)


class LLMClient:
    def __init__(
        self,
        api_key: str = None,
        base_url: str = None,
        model: str = None,
    ):
        self.api_key = api_key or API_KEY
        self.base_url = base_url or BASE_URL
        self.model = model or MODEL

    def _client_kwargs(self) -> dict:
        kwargs = {"timeout": httpx.Timeout(120.0, connect=10.0)}
        proxy = _get_proxy()
        if proxy:
            kwargs["proxy"] = proxy
        return kwargs

    async def stream(
        self,
        messages: list[dict],
        tools: list[dict] = None,
    ) -> AsyncGenerator[LLMEvent, None]:
        """Stream LLM response. Yields thought, text, tool_call, done, error events."""
        payload: dict = {
            "model": self.model,
            "messages": messages,
            "stream": True,
        }
        if tools:
            payload["tools"] = [
                {"type": "function", "function": t} for t in tools
            ]

        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
        }

        try:
            async with httpx.AsyncClient(**self._client_kwargs()) as client:
                async with client.stream(
                    "POST",
                    f"{self.base_url}/chat/completions",
                    json=payload,
                    headers=headers,
                ) as response:
                    if response.status_code != 200:
                        error_body = await response.aread()
                        yield LLMEvent("error", f"API error {response.status_code}: {error_body.decode()}")
                        return

                    current_tool_call: dict = {}

                    async for line in response.aiter_lines():
                        if not line or not line.startswith("data: "):
                            continue
                        data_str = line[6:]
                        if data_str == "[DONE]":
                            # Flush any pending tool calls — yield each individually,
                            # consistent with the finish_reason == "tool_calls" path below
                            # (so consumers always get a single {id, name, arguments} dict).
                            if current_tool_call:
                                for _idx in sorted(current_tool_call.keys()):
                                    yield LLMEvent("tool_call", data=current_tool_call[_idx])
                                current_tool_call = {}
                            yield LLMEvent("done")
                            return

                        try:
                            data = json.loads(data_str)
                            delta = data.get("choices", [{}])[0].get("delta", {})

                            reasoning = delta.get("reasoning_content", "")
                            if reasoning:
                                yield LLMEvent("thought", reasoning)

                            # Tool calls (streaming)
                            tool_parts = delta.get("tool_calls")
                            if tool_parts:
                                for part in tool_parts:
                                    idx = part.get("index", 0)
                                    if idx not in current_tool_call:
                                        current_tool_call[idx] = {
                                            "id": part.get("id", ""),
                                            "name": "",
                                            "arguments": "",
                                        }
                                    tc = current_tool_call[idx]
                                    if part.get("id"):
                                        tc["id"] = part["id"]
                                    fn = part.get("function", {})
                                    if fn.get("name"):
                                        tc["name"] = fn["name"]
                                    if fn.get("arguments"):
                                        tc["arguments"] += fn["arguments"]

                                # Check if finish_reason indicates tool call completion
                                finish = data.get("choices", [{}])[0].get("finish_reason")
                                if finish == "tool_calls":
                                    for idx_key in sorted(current_tool_call.keys()):
                                        tc = current_tool_call[idx_key]
                                        yield LLMEvent("tool_call", data=tc)
                                    current_tool_call = {}

                            content = delta.get("content", "")
                            if content:
                                yield LLMEvent("text", content)

                        except (json.JSONDecodeError, KeyError, IndexError):
                            continue

        except Exception as e:
            yield LLMEvent("error", f"LLM error: {str(e)}")

    async def call(
        self,
        messages: list[dict],
        tools: list[dict] = None,
        timeout: float = 60.0,
    ) -> LLMResponse:
        """Non-streaming call with timeout."""
        full_text = ""
        tool_calls = []

        async def _collect():
            nonlocal full_text, tool_calls
            async for event in self.stream(messages, tools):
                if event.type == "text":
                    full_text += event.content
                elif event.type == "tool_call":
                    tool_calls.append(ToolCall(
                        id=event.data.get("id", ""),
                        name=event.data.get("name", ""),
                        arguments=event.data.get("arguments", "{}"),
                    ))

        try:
            await asyncio.wait_for(_collect(), timeout=timeout)
        except asyncio.TimeoutError:
            full_text += "\n\n[超时：响应时间过长]"

        return LLMResponse(content=full_text, tool_calls=tool_calls)
