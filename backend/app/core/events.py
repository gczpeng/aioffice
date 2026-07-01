"""统一 SSE 事件协议（方案 6.3）。

定义全平台 SSE 事件类型枚举与构造/格式化工具。前端 ``frontend/src/app/sse.ts``
的 ``StreamEvent`` 联合与本模块 ``EventType`` 一一对应。

现状（实事求是）：当前后端旧端点仍使用 ``thought`` / ``item`` / ``phase`` /
``highlight`` 等历史事件名（``helpers.make_sse_response`` 透传 async gen 里的
``type`` 字段）。新增端点应改用此处的标准事件名；旧端点随各自专题迁移时再对齐，
不在本次强行改名，避免破坏现有 4 个 SSE 流。
"""

import json
from enum import Enum


class EventType(str, Enum):
    """统一事件类型。值为 SSE 帧里 ``event:`` 字段的类型名。"""

    TEXT_DELTA = "text.delta"
    THOUGHT_DELTA = "thought.delta"
    TOOL_CALL = "tool.call"
    TOOL_RESULT = "tool.result"
    REVIEW_ISSUE = "review.issue"
    FIELD_EVIDENCE = "field.evidence"
    CITATION = "citation"
    TABLE = "table"
    CHART = "chart"
    FILE_READY = "file.ready"
    TASK_PROGRESS = "task.progress"
    ERROR = "error"
    DONE = "done"


def sse_event(event_type, **data) -> dict:
    """构造一个 SSE 事件字典，供 async gen yield。

    返回 ``{"type": <事件名>, ...data}``，与 ``helpers.make_sse_response`` 期望的
    格式一致。``event_type`` 可为 ``EventType`` 或字符串。
    """
    name = event_type.value if isinstance(event_type, EventType) else str(event_type)
    payload: dict = {"type": name}
    payload.update(data)
    return payload


def format_sse(event: dict, default_event_type: str = "text") -> str:
    """将事件字典格式化为 SSE 文本帧 ``event: ...\\ndata: ...\\n\\n``。

    与原 ``helpers.make_sse_response`` 内联逻辑等价：``type`` 字段作为事件名，
    其余字段 JSON 编码为 data。
    """
    event_type = event.get("type", default_event_type)
    data = {k: v for k, v in event.items() if k != "type"}
    return f"event: {event_type}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"
