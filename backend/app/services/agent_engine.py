"""
Agent Engine — multi-step reasoning loop with tool calling.

Observes LLM output, executes tools, feeds results back, until the
model produces a final answer or max steps are reached.
"""

import json
from typing import AsyncGenerator

from app.services.llm_client import LLMClient, LLMEvent
from app.services.agent_tools import TOOL_DEFINITIONS, execute_tool

AGENT_SYSTEM = (
    "你是专家库AI助手，拥有强大的工具调用能力。你可以搜索专家、查看详情、分析关系路径、统计技能分布等。\n\n"
    "工作方式：\n"
    "1. 分析用户问题，判断需要使用哪些工具\n"
    "2. 调用工具获取数据\n"
    "3. 基于工具返回的数据，综合分析并回答用户\n\n"
    "回答要求：\n"
    "- 使用 Markdown 格式\n"
    "- 提供具体数据和事实依据\n"
    "- 如涉及多个专家，用表格或列表对比\n"
    "- 如发现关系路径，描述中间连接节点\n"
    "- 简洁专业，重点突出"
)


class AgentEngine:
    def __init__(self, llm: LLMClient = None, max_steps: int = 8):
        self.llm = llm or LLMClient()
        self.max_steps = max_steps

    async def run(
        self,
        messages: list[dict],
    ) -> AsyncGenerator[LLMEvent, None]:
        """
        Run the agent loop. Yields:
          - thought: LLM reasoning
          - text: LLM text output (streamed)
          - tool_call: tool being invoked (name + args)
          - tool_result: tool execution result
          - done: loop finished
          - error: something went wrong
        """
        for step in range(self.max_steps):
            has_tool_call = False
            text_chunks = []

            async for event in self.llm.stream(messages, tools=TOOL_DEFINITIONS):
                if event.type == "error":
                    yield event
                    return

                if event.type == "thought":
                    yield event

                elif event.type == "text":
                    text_chunks.append(event.content)
                    yield event

                elif event.type == "tool_call":
                    has_tool_call = True
                    tool_name = event.data.get("name", "")
                    try:
                        tool_args = json.loads(event.data.get("arguments", "{}"))
                    except json.JSONDecodeError:
                        tool_args = {}

                    yield LLMEvent("tool_call", data={
                        "name": tool_name,
                        "arguments": tool_args,
                    })

                    result_str = execute_tool(tool_name, tool_args)

                    yield LLMEvent("tool_result", data={
                        "name": tool_name,
                        "result": result_str[:2000],
                    })

                    # Append tool call + result to conversation
                    messages.append({
                        "role": "assistant",
                        "content": None,
                        "tool_calls": [{
                            "id": event.data.get("id", ""),
                            "type": "function",
                            "function": {
                                "name": tool_name,
                                "arguments": event.data.get("arguments", "{}"),
                            },
                        }],
                    })
                    messages.append({
                        "role": "tool",
                        "tool_call_id": event.data.get("id", ""),
                        "content": result_str[:4000],
                    })

                elif event.type == "done":
                    pass  # handled below

            if not has_tool_call:
                # Model produced final answer without tool calls
                break

        yield LLMEvent("done")
