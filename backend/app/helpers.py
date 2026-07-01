"""Shared helpers for the Flask application."""

import asyncio

from flask import Response, jsonify, stream_with_context, g

from app.core.events import format_sse
from app.core.errors import code_value


def make_sse_response(async_gen_func, *args, default_event_type="text", **kwargs):
    """Bridge an async generator into a Flask SSE Response.

    *async_gen_func* must be an async generator function (accepting
    ``*args`` / ``**kwargs``).  Each yielded dict is emitted as an SSE
    event.  The ``type`` key (if present) becomes the SSE event name;
    all other keys are JSON-encoded as the data payload.
    """
    def event_stream():
        loop = asyncio.new_event_loop()
        asyncio.set_event_loop(loop)

        gen = async_gen_func(*args, **kwargs)
        try:
            while True:
                try:
                    event = loop.run_until_complete(gen.__anext__())
                    yield format_sse(event, default_event_type)
                except StopAsyncIteration:
                    break
        finally:
            loop.run_until_complete(gen.aclose())
            loop.close()

    return Response(stream_with_context(event_stream()), mimetype="text/event-stream")


def _request_id():
    """读取当前请求的 request_id（无请求上下文或未设置时返回 None）。"""
    try:
        return getattr(g, "request_id", None)
    except Exception:
        return None


def ok(data=None, message="success"):
    """统一成功响应：``{code:0, message, data, request_id}``。"""
    return jsonify({
        "code": 0,
        "message": message,
        "data": data,
        "request_id": _request_id(),
    })


def fail(message, code=1):
    """统一失败响应：``{code, message, data:None, request_id}``。

    ``code`` 可为整数（兼容旧调用）或 ``ErrorCode``（新调用，语义化错误码）。
    """
    return jsonify({
        "code": code_value(code),
        "message": message,
        "data": None,
        "request_id": _request_id(),
    })
