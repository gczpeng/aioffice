"""任务存储 —— 平台级后台任务表（方案 6.8）。

OCR、RAG 建库、Excel 导入、文档生成等长任务的统一状态跟踪。
连接模式参考 ``reimbursement/db.py``（WAL + 每次新建/关闭）。
任务表设计上独立于具体专题，按 ``topic_id`` 归属，供任务中心与轮询使用。
"""

import os
import time
import json
import sqlite3
import uuid

_BACKEND_ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DB_PATH = os.getenv("TASKS_DB_PATH", os.path.join(_BACKEND_ROOT, "data", "tasks.db"))

# 任务状态机（方案 6.8）：
#   queued -> running -> succeeded
#   queued -> running -> failed
#   running -> cancelled
#   failed -> retrying -> running
VALID_STATUS = {"queued", "running", "succeeded", "failed", "cancelled", "retrying"}


def _get_conn():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    return conn


def init_db():
    os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
    with _get_conn() as c:
        c.execute(
            """
            CREATE TABLE IF NOT EXISTS tasks (
                id TEXT PRIMARY KEY,
                session_id TEXT,
                topic_id TEXT NOT NULL,
                type TEXT NOT NULL,
                status TEXT NOT NULL,
                progress INTEGER DEFAULT 0,
                input_json TEXT,
                result_json TEXT,
                error_json TEXT,
                created_at REAL NOT NULL,
                updated_at REAL NOT NULL
            )
            """
        )
        c.execute("CREATE INDEX IF NOT EXISTS idx_tasks_session ON tasks(session_id)")
        c.execute("CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status)")


def _row_to_dict(row):
    if row is None:
        return None
    d = dict(row)
    for k in ("input_json", "result_json", "error_json"):
        raw = d.get(k)
        if raw:
            try:
                d[k] = json.loads(raw)
            except (json.JSONDecodeError, TypeError):
                pass
    return d


def create_task(*, topic_id, type, session_id=None, input_data=None, status="queued"):
    """创建一条任务，返回完整任务字典。"""
    if status not in VALID_STATUS:
        raise ValueError(f"invalid status: {status}")
    now = time.time()
    tid = f"task_{uuid.uuid4().hex[:16]}"
    with _get_conn() as c:
        c.execute(
            """
            INSERT INTO tasks (id, session_id, topic_id, type, status, progress,
                               input_json, result_json, error_json, created_at, updated_at)
            VALUES (?,?,?,?,?,?,?,?,?,?,?)
            """,
            (
                tid, session_id, topic_id, type, status, 0,
                json.dumps(input_data, ensure_ascii=False) if input_data is not None else None,
                None, None, now, now,
            ),
        )
    return get_task(tid)


def get_task(task_id):
    with _get_conn() as c:
        row = c.execute("SELECT * FROM tasks WHERE id=?", (task_id,)).fetchone()
    return _row_to_dict(row)


def list_tasks(*, session_id=None, topic_id=None, status=None, limit=50):
    sql = "SELECT * FROM tasks WHERE 1=1"
    params = []
    if session_id:
        sql += " AND session_id=?"
        params.append(session_id)
    if topic_id:
        sql += " AND topic_id=?"
        params.append(topic_id)
    if status:
        sql += " AND status=?"
        params.append(status)
    sql += " ORDER BY created_at DESC LIMIT ?"
    params.append(limit)
    with _get_conn() as c:
        rows = c.execute(sql, params).fetchall()
    return [_row_to_dict(r) for r in rows]


def update_task(task_id, *, status=None, progress=None, result_data=None, error_data=None):
    """更新任务状态/进度/结果/错误；仅更新提供的字段。任务不存在返回 None。"""
    if status is not None and status not in VALID_STATUS:
        raise ValueError(f"invalid status: {status}")
    fields, params = [], []
    if status is not None:
        fields.append("status=?")
        params.append(status)
    if progress is not None:
        fields.append("progress=?")
        params.append(max(0, min(100, int(progress))))
    if result_data is not None:
        fields.append("result_json=?")
        params.append(json.dumps(result_data, ensure_ascii=False))
    if error_data is not None:
        fields.append("error_json=?")
        params.append(json.dumps(error_data, ensure_ascii=False))
    if not fields:
        return get_task(task_id)
    fields.append("updated_at=?")
    params.append(time.time())
    params.append(task_id)
    with _get_conn() as c:
        cur = c.execute(f"UPDATE tasks SET {', '.join(fields)} WHERE id=?", params)
        if cur.rowcount == 0:
            return None
    return get_task(task_id)
