"""统一 Agent 路由 —— POST /api/agent/chat（方案 6.5、里程碑 M2）。

平台级 Agent：同一端点可调用专家 / 报销 / 制度等多专题工具（经 ToolRegistry）。
SSE 流式产出 thought / text / tool_call / tool_result / done / error 事件，
事件名与现有 /api/expert/ai/agent 保持一致，便于前端统一渲染。
"""

import json
from flask import Blueprint, request

from app.helpers import make_sse_response, fail
from app.core.errors import ErrorCode
from app.core.agent import PlatformAgentEngine, PLATFORM_SYSTEM

agent_bp = Blueprint("agent", __name__, url_prefix="/api/agent")

_engine = PlatformAgentEngine()


def _build_messages(message: str, history: list, topic: str) -> list:
    messages = [{"role": "system", "content": PLATFORM_SYSTEM}]
    if history:
        messages.extend(history)
    messages.append({"role": "user", "content": message})
    return messages


@agent_bp.route("/chat", methods=["POST"])
def chat():
    body = request.get_json(silent=True) or {}
    message = (body.get("message") or "").strip()
    if not message:
        return fail("message 不能为空", ErrorCode.VALIDATION_ERROR)
    topic = body.get("topic")  # 可选：限定工具专题域（如 reimbursement / talent / policy）
    topic_ids = [topic] if topic else None

    messages = _build_messages(message, body.get("history") or [], topic)

    async def _gen():
        async for event in _engine.run(messages, topic_ids=topic_ids):
            if event.type == "thought":
                yield {"type": "thought", "content": event.content}
            elif event.type == "text":
                yield {"type": "text", "content": event.content}
            elif event.type == "tool_call":
                yield {"type": "tool_call", "content": json.dumps(event.data, ensure_ascii=False)}
            elif event.type == "tool_result":
                yield {"type": "tool_result", "content": json.dumps(event.data, ensure_ascii=False)}
            elif event.type == "error":
                yield {"type": "error", "content": event.content}
            elif event.type == "done":
                yield {"type": "done"}

    return make_sse_response(_gen, default_event_type="text")
