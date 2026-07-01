"""平台 Agent 引擎（方案 6.5）。

解耦专家库绑定：通过 ``ToolRegistry`` 按专题取工具，通过 ``LLMGateway`` 调 LLM，
通用 system prompt（不写死「专家库助手」）。现有 ``services/agent_engine.py``
（专家专用）保持不变，本引擎服务 ``/api/agent/chat``，可跨专家/报销/制度专题。
"""

import json
from typing import AsyncGenerator, Optional

from app.services.llm_client import LLMEvent
from app.core.llm_gateway import LLMGateway
from app.core.tool_registry import ToolRegistry, ToolDefinition
from app.services import agent_tools
from app.modules.reimbursement import db as reimbursement_db
from app.modules.policy_atlas import db as policy_atlas_db

PLATFORM_SYSTEM = (
    "你是 AIOffice 智能办公助手，拥有跨专题的工具调用能力（专家库、智能报销、制度全景）。\n"
    "工作方式：\n"
    "1. 分析用户问题，判断需要哪些工具\n"
    "2. 调用工具获取数据\n"
    "3. 基于工具返回的数据，综合分析并回答\n\n"
    "回答要求：使用 Markdown 格式；提供具体事实依据；涉及多条数据用表格或列表对比；简洁专业。"
)


# ── 跨专题工具 handler ──────────────────────────────────────────────────

def _list_reimbursement_templates(args: dict) -> str:
    templates = reimbursement_db.list_templates(args.get("scenario_type"))
    return json.dumps(
        {"count": len(templates), "templates": templates},
        ensure_ascii=False, default=str,
    )


def _policy_overview(args: dict) -> str:
    return json.dumps(policy_atlas_db.overview(), ensure_ascii=False, default=str)


def build_default_registry() -> ToolRegistry:
    """注册平台默认工具集：专家（复用 agent_tools）+ 报销 + 制度。"""
    reg = ToolRegistry()

    # 专家工具：复用现有 agent_tools 的 schema 与执行器
    for schema in agent_tools.TOOL_DEFINITIONS:
        name = schema["name"]
        reg.register(ToolDefinition(
            name=name,
            description=schema["description"],
            parameters=schema["parameters"],
            topic_ids=["talent", "expert"],
            # 默认参数捕获当前 name，避免循环闭包陷阱
            handler=lambda args, _name=name: agent_tools.execute_tool(_name, args),
        ))

    # 报销：列出可用模板
    reg.register(ToolDefinition(
        name="list_reimbursement_templates",
        description="列出智能报销可用的模板，可选按场景类型过滤（travel差旅 / reception接待 / office_purchase办公采购 / other其他）。",
        parameters={
            "type": "object",
            "properties": {
                "scenario_type": {"type": "string", "description": "报销场景类型，不填返回全部"},
            },
        },
        topic_ids=["reimbursement"],
        handler=_list_reimbursement_templates,
    ))

    # 制度全景：总体统计与健康度
    reg.register(ToolDefinition(
        name="get_policy_overview",
        description="获取制度全景的总体统计：各级别、各状态、各分类的制度数量与健康度评分。",
        parameters={"type": "object", "properties": {}},
        topic_ids=["policy"],
        handler=_policy_overview,
    ))

    return reg


# 模块级默认实例（注册时不触达 db，仅存 handler，调用时才读 db）
default_registry = build_default_registry()


class PlatformAgentEngine:
    """平台 Agent：LLMGateway + ToolRegistry，按专题动态装配工具。"""

    def __init__(
        self,
        llm: LLMGateway = None,
        tool_registry: ToolRegistry = None,
        max_steps: int = 8,
    ):
        self.llm = llm or LLMGateway()
        self.tool_registry = tool_registry or default_registry
        self.max_steps = max_steps

    async def run(
        self,
        messages: list,
        topic_ids: Optional[list] = None,
    ) -> AsyncGenerator[LLMEvent, None]:
        """运行 Agent 循环，yield LLMEvent（thought/text/tool_call/tool_result/done/error）。

        topic_ids 限定本次可用工具的专题域；None 表示全部工具。
        """
        tools_schema = self.tool_registry.get_schemas(topic_ids=topic_ids)

        for _step in range(self.max_steps):
            has_tool_call = False
            async for event in self.llm.stream(messages, tools=tools_schema):
                if event.type == "error":
                    yield event
                    return
                if event.type == "thought":
                    yield event
                elif event.type == "text":
                    yield event
                elif event.type == "tool_call":
                    has_tool_call = True
                    tool_name = event.data.get("name", "")
                    try:
                        tool_args = json.loads(event.data.get("arguments", "{}"))
                    except json.JSONDecodeError:
                        tool_args = {}

                    yield LLMEvent("tool_call", data={"name": tool_name, "arguments": tool_args})
                    result_str = self.tool_registry.execute(tool_name, tool_args)
                    yield LLMEvent("tool_result", data={"name": tool_name, "result": result_str[:2000]})

                    # 回灌 tool_call + tool_result 到对话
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

            if not has_tool_call:
                break  # 模型给出最终答案（无工具调用）

        yield LLMEvent("done")
