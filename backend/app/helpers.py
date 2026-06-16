"""Shared helpers for the Flask application."""

import asyncio
import json

from flask import Response, jsonify, stream_with_context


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
                    event_type = event.get("type", default_event_type)
                    event_data = {k: v for k, v in event.items() if k != "type"}
                    yield f"event: {event_type}\ndata: {json.dumps(event_data, ensure_ascii=False)}\n\n"
                except StopAsyncIteration:
                    break
        finally:
            loop.run_until_complete(gen.aclose())
            loop.close()

    return Response(stream_with_context(event_stream()), mimetype="text/event-stream")


def ok(data=None, message="success"):
    """统一成功响应：``{"code": 0, "message": ..., "data": ...}``。"""
    return jsonify({"code": 0, "message": message, "data": data})


def fail(message, code=1):
    """统一失败响应：``{"code": code, "message": ..., "data": None}``。"""
    return jsonify({"code": code, "message": message, "data": None})
