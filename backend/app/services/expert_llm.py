"""
Expert Database LLM Service — AI-powered operations for expert database.

Provides:
  - stream_extract_profile: Extract structured expert data from documents
  - stream_expert_chat: General chat + search/match/analyze via action routing
"""

import os
import json
import asyncio
import httpx
from typing import AsyncGenerator

from app.services import expert_db

API_KEY = os.getenv("DEEPSEEK_API_KEY")
BASE_URL = os.getenv("DEEPSEEK_BASE_URL", "https://api.deepseek.com")
MODEL = os.getenv("DEEPSEEK_MODEL", "deepseek-chat")

# ── System Prompts ─────────────────────────────────────────────────────

EXTRACT_SYSTEM = (
    "你是一个专业的信息提取助手。请从用户提供的文档内容中提取人物（专家）的结构化信息。\n\n"
    "请严格以 JSON 格式输出，不要输出任何其他内容。格式如下：\n"
    "{\n"
    '  "person": {\n'
    '    "name": "姓名",\n'
    '    "title": "职务/职称",\n'
    '    "honors": "荣誉/头衔",\n'
    '    "phone": "联系电话",\n'
    '    "email": "邮箱",\n'
    '    "techDomain": "技术领域",\n'
    '    "techType": "技术类型",\n'
    '    "techDirection": "技术方向",\n'
    '    "researchFocus": "研究方向",\n'
    '    "achievements": "代表性成果"\n'
    "  },\n"
    '  "skills": ["技能1", "技能2"],\n'
    '  "org": "所在单位/机构",\n'
    '  "education": {\n'
    '    "institution": "毕业院校",\n'
    '    "degree": "学位",\n'
    '    "field": "专业"\n'
    "  },\n"
    '  "projects": [\n'
    '    {"name": "项目名称", "role": "担任角色", "description": "简介"}\n'
    "  ]\n"
    "}\n\n"
    "如果文档中缺少某些字段，对应值设为 null。skills 和 projects 为数组。"
)

CHAT_SYSTEM = (
    "你是专家库管理助手。你可以帮助用户了解专家库中的数据，回答关于专家、技能、机构的问题。\n"
    "请基于提供的专家库数据进行回答。如果库中没有相关数据，请如实说明。\n"
    "回答应简洁专业，重点突出。"
)

SEARCH_SYSTEM = (
    "你是专家检索助手。用户会提供搜索需求，请从提供的专家列表中找到最匹配的专家。\n\n"
    "请以 JSON 格式输出检索结果：\n"
    "{\n"
    '  "results": [\n'
    "    {\n"
    '      "id": "专家ID",\n'
    '      "name": "姓名",\n'
    '      "score": 0.95,\n'
    '      "reason": "匹配原因"\n'
    "    }\n"
    "  ],\n"
    '  "summary": "检索结果概述"\n'
    "}\n"
    "按匹配度从高到低排序，score 范围 0-1。最多返回10个结果。"
)

MATCH_SYSTEM = (
    "你是专家匹配助手。用户会描述一个需求（如项目需求、技术方向），请从专家库中找到最合适的专家。\n\n"
    "请以 JSON 格式输出匹配结果：\n"
    "{\n"
    '  "matches": [\n'
    "    {\n"
    '      "id": "专家ID",\n'
    '      "name": "姓名",\n'
    '      "score": 0.90,\n'
    '      "reason": "匹配理由",\n'
    '      "suggestions": "使用建议"\n'
    "    }\n"
    "  ],\n"
    '  "analysis": "整体匹配分析"\n'
    "}\n"
    "按匹配度从高到低排序。每个专家提供详细的匹配理由和使用建议。"
)

ANALYZE_SYSTEM = (
    "你是专家库分析助手。请对提供的专家库数据进行全面分析，包括：\n"
    "1. 人才分布概况（按领域、机构等维度）\n"
    "2. 技能覆盖情况与缺口分析\n"
    "3. 人才梯队结构评估\n"
    "4. 改进建议\n\n"
    "请以 Markdown 格式输出分析报告，内容详实、数据驱动。"
)


# ── Shared Streaming Helper ────────────────────────────────────────────

def _get_proxy():
    """Use HTTP proxy if configured, ignore SOCKS all_proxy to avoid socksio issues."""
    http_proxy = os.environ.get("HTTPS_PROXY") or os.environ.get("HTTP_PROXY")
    return http_proxy or None


async def _stream_llm(system_prompt: str, user_message: str) -> AsyncGenerator[dict, None]:
    """Generic streaming LLM call, yields text chunks."""
    payload = {
        "model": MODEL,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_message},
        ],
        "stream": True,
    }
    headers = {
        "Authorization": f"Bearer {API_KEY}",
        "Content-Type": "application/json",
    }
    client_kwargs: dict = {"timeout": httpx.Timeout(120.0, connect=10.0)}
    proxy = _get_proxy()
    if proxy:
        client_kwargs["proxy"] = proxy

    try:
        async with httpx.AsyncClient(**client_kwargs) as client:
            async with client.stream("POST", f"{BASE_URL}/chat/completions", json=payload, headers=headers) as response:
                if response.status_code != 200:
                    error_body = await response.aread()
                    yield {"type": "error", "content": f"API error {response.status_code}: {error_body.decode()}"}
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

                        reasoning = delta.get("reasoning_content", "")
                        if reasoning:
                            yield {"type": "thought", "content": reasoning}

                        content = delta.get("content", "")
                        if content:
                            yield {"type": "text", "content": content}
                    except Exception:
                        continue

    except Exception as e:
        yield {"type": "error", "content": f"LLM error: {str(e)}"}


# ── AI Functions ───────────────────────────────────────────────────────

async def stream_extract_profile(file_content: str) -> AsyncGenerator[dict, None]:
    """Extract structured expert profile from document content."""
    user_message = f"请从以下文档内容中提取专家的结构化信息：\n\n{file_content[:8000]}"
    collected = ""
    async for event in _stream_llm(EXTRACT_SYSTEM, user_message):
        if event["type"] == "text":
            collected += event["content"]
            yield event
        elif event["type"] == "thought":
            yield event
        elif event["type"] == "error":
            yield event
            return

    # Try to parse the collected JSON and yield as structured data
    try:
        # Strip markdown code fences if present
        text = collected.strip()
        if text.startswith("```"):
            text = text.split("\n", 1)[-1]
        if text.endswith("```"):
            text = text.rsplit("```", 1)[0]
        text = text.strip()

        data = json.loads(text)
        yield {"type": "extracted", "data": data}
    except json.JSONDecodeError:
        yield {"type": "raw", "content": collected}


async def stream_expert_chat(message: str, action: str = "chat") -> AsyncGenerator[dict, None]:
    """Route to appropriate AI handler based on action type."""
    if action == "search":
        graph_data = expert_db.serialize_persons_brief()
        user_message = f"以下是目前专家库中的专家列表：\n{graph_data}\n\n用户搜索需求：{message}"
        async for event in _stream_llm(SEARCH_SYSTEM, user_message):
            yield event

    elif action == "match":
        graph_data = expert_db.serialize_persons_brief()
        user_message = f"以下是目前专家库中的专家列表：\n{graph_data}\n\n用户需求描述：{message}"
        async for event in _stream_llm(MATCH_SYSTEM, user_message):
            yield event

    elif action == "analyze":
        graph_data = expert_db.serialize_graph_for_llm()
        user_message = f"以下是专家库的详细数据：\n{graph_data}\n\n请对专家库进行综合分析。"
        async for event in _stream_llm(ANALYZE_SYSTEM, user_message):
            yield event

    else:  # chat
        graph_data = expert_db.serialize_graph_for_llm()
        user_message = f"专家库数据：\n{graph_data}\n\n用户问题：{message}"
        async for event in _stream_llm(CHAT_SYSTEM, user_message):
            yield event


async def _collect_stream(system_prompt: str, user_message: str) -> str:
    """Collect full streaming response with a 60s timeout."""
    full_text = ""

    async def _collect():
        nonlocal full_text
        async for event in _stream_llm(system_prompt, user_message):
            if event["type"] == "text":
                full_text += event["content"]

    try:
        await asyncio.wait_for(_collect(), timeout=60.0)
    except asyncio.TimeoutError:
        full_text += "\n\n[超时：响应时间过长，请精简查询后重试]"
    return full_text


def _strip_code_fences(text: str) -> str:
    text = text.strip()
    if text.startswith("```"):
        text = text.split("\n", 1)[-1] if "\n" in text else text[3:]
    if text.endswith("```"):
        text = text[:-3]
    return text.strip()


async def search_experts(query: str) -> dict:
    """Non-streaming search (for API use)."""
    graph_data = expert_db.serialize_persons_brief()
    user_message = f"专家列表：\n{graph_data}\n\n搜索：{query}"
    full_text = await _collect_stream(SEARCH_SYSTEM, user_message)
    try:
        return json.loads(_strip_code_fences(full_text))
    except json.JSONDecodeError:
        return {"results": [], "summary": full_text}


async def match_experts(requirements: str) -> dict:
    """Non-streaming match (for API use)."""
    graph_data = expert_db.serialize_persons_brief()
    user_message = f"专家列表：\n{graph_data}\n\n需求：{requirements}"
    full_text = await _collect_stream(MATCH_SYSTEM, user_message)
    try:
        return json.loads(_strip_code_fences(full_text))
    except json.JSONDecodeError:
        return {"matches": [], "analysis": full_text}


async def analyze_graph() -> dict:
    """Non-streaming analysis (for API use)."""
    graph_data = expert_db.serialize_graph_for_llm()
    full_text = await _collect_stream(ANALYZE_SYSTEM, f"专家库数据：\n{graph_data}\n\n请进行综合分析。")
    return {"analysis": full_text}
