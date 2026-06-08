import os
import json
import httpx
from typing import AsyncGenerator
from .stream_parser import StreamParser

API_KEY = os.getenv("DEEPSEEK_API_KEY")
BASE_URL = os.getenv("DEEPSEEK_BASE_URL", "https://api.deepseek.com")
MODEL = os.getenv("DEEPSEEK_MODEL", "deepseek-chat")

SYSTEM_MESSAGE = (
    "请根据用户的要求对提供的文档内容进行审查。\n"
    "如果提供了标准文档内容，请将其作为审查的基准。\n\n"
    "输出规则：\n"
    "直接输出审查结果，严格以 JSON 数组格式输出，不要输出任何其他内容。格式如下：\n"
    "[\n"
    "  {\n"
    '    "id": "段落ID（如 p_5，必须与输入文档中的 id 一致）",\n'
    '    "content": "发现的具体问题描述",\n'
    '    "severity": "high 或 medium 或 low",\n'
    '    "suggestion": "具体的修改建议",\n'
    '    "quote": "引用的原文内容片段（不超过100字）",\n'
    '    "category": "问题分类（如：格式问题、内容风险、逻辑矛盾、合规问题、数据错误）"\n'
    "  }\n"
    "]\n\n"
    "注意：\n"
    "- id 必须是输入文档中实际存在的段落 ID\n"
    "- severity 只能是 high、medium、low 三种\n"
    "- quote 字段引用原文中对应的具体文字\n"
    "- category 字段对问题进行分类\n"
    "- 每个问题单独一个对象，不要遗漏严重程度标注\n"
    "- 只输出 JSON 数组，不要输出任何额外文本"
)


async def stream_review_results(
    doc_content: list,
    user_prompt: str,
    standard_content: str = None
) -> AsyncGenerator[dict, None]:
    """
    Streams review results from DeepSeek, parsing into typed events.

    Yields dicts with:
      {"type": "thought", "content": "..."}   — from native reasoning_content
      {"type": "item", "item": {...}}         — parsed JSON items
      {"type": "done", "total": N}            — stream complete
      {"type": "raw_text", "content": "..."}  — fallback
    """
    user_message = f"审查要求：{user_prompt}\n\n"
    if standard_content:
        user_message += f"参考标准内容：\n{json.dumps(standard_content, ensure_ascii=False)}\n\n"
    user_message += "待审查文档内容：\n"
    user_message += json.dumps(doc_content, ensure_ascii=False)

    payload = {
        "model": MODEL,
        "messages": [
            {"role": "system", "content": SYSTEM_MESSAGE},
            {"role": "user", "content": user_message}
        ],
        "stream": True
    }

    headers = {
        "Authorization": f"Bearer {API_KEY}",
        "Content-Type": "application/json"
    }

    parser = StreamParser()
    # Buffer for pre-JSON thinking content (Qwen puts thinking in regular content)
    thinking_buffer = ""
    json_started = False

    try:
        async with httpx.AsyncClient(timeout=httpx.Timeout(120.0, connect=10.0)) as client:
            async with client.stream("POST", f"{BASE_URL}/chat/completions", json=payload, headers=headers) as response:
                if response.status_code != 200:
                    error_body = await response.aread()
                    yield {"type": "raw_text", "content": f"Error: API returned status {response.status_code}: {error_body.decode()}"}
                    return

                async for line in response.aiter_lines():
                    if not line or not line.startswith("data: "):
                        continue

                    data_str = line[6:]
                    if data_str == "[DONE]":
                        break

                    try:
                        data = json.loads(data_str)
                        delta = data.get("choices", [{}])[0].get("delta", {})

                        # Native reasoning content (DeepSeek-style)
                        reasoning = delta.get("reasoning_content", "")
                        if reasoning:
                            yield {"type": "thought", "content": reasoning}

                        # Actual content output
                        content = delta.get("content", "")
                        if content:
                            if not json_started:
                                # Qwen puts thinking in content — buffer until JSON starts
                                thinking_buffer += content
                                if "[" in thinking_buffer:
                                    before, after = thinking_buffer.split("[", 1)
                                    if before.strip():
                                        yield {"type": "thought", "content": before}
                                    json_started = True
                                    events = parser.feed("[" + after)
                                    for event_type, event_data in events:
                                        yield {"type": event_type, **event_data}
                                elif len(thinking_buffer) > 50:
                                    # Flush thinking content incrementally
                                    yield {"type": "thought", "content": thinking_buffer}
                                    thinking_buffer = ""
                            else:
                                events = parser.feed(content)
                                for event_type, event_data in events:
                                    yield {"type": event_type, **event_data}
                    except Exception:
                        continue

        # Flush any remaining buffered content
        for event_type, event_data in parser.flush():
            yield {"type": event_type, **event_data}

    except Exception as e:
        yield {"type": "raw_text", "content": f"Error calling LLM: {str(e)}"}
