"""任务路由 —— /api/tasks（方案 6.8）。

平台级后台任务的创建/查询/列表/更新。所有响应走统一信封（含 request_id）。
"""

from flask import Blueprint, request

from app.helpers import ok, fail
from app.core.errors import ErrorCode
from app.core import task_store

tasks_bp = Blueprint("tasks", __name__, url_prefix="/api/tasks")


@tasks_bp.route("", methods=["POST"])
def create():
    body = request.get_json(silent=True) or {}
    topic_id = (body.get("topic_id") or "").strip()
    task_type = (body.get("type") or "").strip()
    if not topic_id or not task_type:
        return fail("topic_id 和 type 不能为空", ErrorCode.VALIDATION_ERROR)
    try:
        task = task_store.create_task(
            topic_id=topic_id,
            type=task_type,
            session_id=body.get("session_id"),
            input_data=body.get("input"),
            status=body.get("status", "queued"),
        )
    except ValueError as e:
        return fail(str(e), ErrorCode.VALIDATION_ERROR)
    return ok(task)


@tasks_bp.route("", methods=["GET"])
def list_():
    return ok(task_store.list_tasks(
        session_id=request.args.get("session_id"),
        topic_id=request.args.get("topic_id"),
        status=request.args.get("status"),
    ))


@tasks_bp.route("/<task_id>", methods=["GET"])
def detail(task_id):
    task = task_store.get_task(task_id)
    if task is None:
        return fail(f"任务 {task_id} 不存在", ErrorCode.NOT_FOUND)
    return ok(task)


@tasks_bp.route("/<task_id>", methods=["PATCH"])
def update(task_id):
    body = request.get_json(silent=True) or {}
    try:
        task = task_store.update_task(
            task_id,
            status=body.get("status"),
            progress=body.get("progress"),
            result_data=body.get("result"),
            error_data=body.get("error"),
        )
    except ValueError as e:
        return fail(str(e), ErrorCode.VALIDATION_ERROR)
    if task is None:
        return fail(f"任务 {task_id} 不存在", ErrorCode.NOT_FOUND)
    return ok(task)
