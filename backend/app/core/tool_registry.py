"""工具注册表（方案 6.6）。

平台 Agent 通过本注册表按专题取工具 schema 并执行，解耦具体专题实现。
每个 ``ToolDefinition`` 含 OpenAI function schema、handler（接收 args dict、返回
JSON 字符串）与归属 ``topic_ids``。``ToolRegistry`` 提供 ``register`` / ``get_schemas``
/ ``execute``，Agent 据此动态装配工具集。
"""

import json
from dataclasses import dataclass, field
from typing import Callable, Optional


@dataclass
class ToolDefinition:
    name: str
    description: str
    parameters: dict
    handler: Callable[[dict], str]
    topic_ids: list = field(default_factory=list)


class ToolRegistry:
    def __init__(self):
        self._tools: dict = {}

    def register(self, tool: ToolDefinition) -> None:
        self._tools[tool.name] = tool

    def get(self, name: str) -> Optional[ToolDefinition]:
        return self._tools.get(name)

    def names(self) -> list:
        return list(self._tools.keys())

    def get_schemas(self, topic_ids: list = None, names: list = None) -> list:
        """返回 OpenAI function schema 列表（``{name, description, parameters}``）。

        可按专题（topic_ids 取交集）或工具名过滤；都不传则返回全部。
        """
        schemas = []
        for tool in self._tools.values():
            if names is not None and tool.name not in names:
                continue
            if topic_ids is not None and not set(tool.topic_ids).intersection(topic_ids):
                continue
            schemas.append({
                "name": tool.name,
                "description": tool.description,
                "parameters": tool.parameters,
            })
        return schemas

    def execute(self, name: str, arguments: dict) -> str:
        """执行工具，返回 JSON 字符串；未知工具或异常均返回 error JSON（不抛）。"""
        tool = self._tools.get(name)
        if tool is None:
            return json.dumps({"error": f"Unknown tool: {name}"}, ensure_ascii=False)
        try:
            return tool.handler(arguments or {})
        except Exception as e:
            return json.dumps({"error": f"Tool execution failed: {e}"}, ensure_ascii=False)
