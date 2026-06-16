"""
智能报销数据库层 —— 原生 sqlite3（仿 app/services/expert_db.py 风格）。

8 张表：user_profiles / templates / template_fields / reimbursement_tasks /
materials / extracted_fields / generated_files / operation_logs。
独立库 backend/data/reimbursement/reimbursement.db（env REIMBURSEMENT_DB_PATH 可覆盖）。
"""

import json
import os
import sqlite3
import time
import datetime

from app.modules.reimbursement.constants import DB_PATH, DATA_DIR

# user_profiles 可更新列白名单
PROFILE_COLUMNS = [
    "name", "department", "employee_no", "phone", "email",
    "bank_name", "bank_account", "account_name",
    "default_approver", "default_cost_center",
]


def _get_conn() -> sqlite3.Connection:
    conn = sqlite3.connect(str(DB_PATH))
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("PRAGMA foreign_keys=ON")
    return conn


def _iso(ts):
    """REAL 时间戳 → ISO 字符串（对齐 API 契约）。"""
    if ts is None:
        return None
    try:
        return datetime.datetime.fromtimestamp(float(ts)).isoformat()
    except (TypeError, ValueError):
        return ts


def _row_dict(row) -> dict:
    """Row → dict，并把 *_at 时间戳转 ISO，is_active 转 bool。"""
    if row is None:
        return None
    d = dict(row)
    for k, v in list(d.items()):
        if k.endswith("_at") and isinstance(v, (int, float)):
            d[k] = _iso(v)
    if "is_active" in d:
        d["is_active"] = bool(d["is_active"])
    if "required" in d:
        d["required"] = bool(d["required"])
    return d


def init_db():
    """幂等建表 + seed 默认用户档案。"""
    os.makedirs(str(DATA_DIR), exist_ok=True)
    conn = _get_conn()
    try:
        conn.executescript("""
            CREATE TABLE IF NOT EXISTS user_profiles (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT,
                department TEXT,
                employee_no TEXT,
                phone TEXT,
                email TEXT,
                bank_name TEXT,
                bank_account TEXT,
                account_name TEXT,
                default_approver TEXT,
                default_cost_center TEXT,
                created_at REAL NOT NULL,
                updated_at REAL NOT NULL
            );

            CREATE TABLE IF NOT EXISTS templates (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                description TEXT,
                module TEXT DEFAULT 'reimbursement',
                scenario_type TEXT,
                file_path TEXT NOT NULL,
                is_active INTEGER DEFAULT 1,
                created_at REAL NOT NULL
            );

            CREATE TABLE IF NOT EXISTS template_fields (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                template_id INTEGER NOT NULL,
                field_key TEXT NOT NULL,
                field_label TEXT NOT NULL,
                placeholder TEXT,
                required INTEGER DEFAULT 0,
                source_type TEXT DEFAULT 'manual',
                field_type TEXT DEFAULT 'text',
                options TEXT,
                sort_order INTEGER DEFAULT 0,
                created_at REAL NOT NULL,
                FOREIGN KEY(template_id) REFERENCES templates(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS reimbursement_tasks (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER DEFAULT 1,
                template_id INTEGER,
                template_ids TEXT,
                scenario_type TEXT NOT NULL,
                status TEXT DEFAULT 'draft',
                stage TEXT DEFAULT 'intent_confirmed',
                created_at REAL NOT NULL,
                updated_at REAL NOT NULL
            );

            CREATE TABLE IF NOT EXISTS materials (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                task_id INTEGER,
                user_id INTEGER DEFAULT 1,
                file_name TEXT NOT NULL,
                file_path TEXT NOT NULL,
                material_type TEXT,
                ocr_text TEXT,
                confidence REAL,
                created_at REAL NOT NULL,
                FOREIGN KEY(task_id) REFERENCES reimbursement_tasks(id) ON DELETE SET NULL
            );

            CREATE TABLE IF NOT EXISTS extracted_fields (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                task_id INTEGER NOT NULL,
                field_key TEXT NOT NULL,
                field_value TEXT DEFAULT '',
                source TEXT DEFAULT 'manual',
                status TEXT DEFAULT 'missing',
                confidence REAL,
                evidence TEXT,
                created_at REAL NOT NULL,
                FOREIGN KEY(task_id) REFERENCES reimbursement_tasks(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS generated_files (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                task_id INTEGER NOT NULL,
                file_name TEXT NOT NULL,
                file_path TEXT NOT NULL,
                file_type TEXT DEFAULT 'docx',
                created_at REAL NOT NULL,
                FOREIGN KEY(task_id) REFERENCES reimbursement_tasks(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS operation_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER,
                task_id INTEGER,
                action TEXT NOT NULL,
                detail TEXT,
                created_at REAL NOT NULL
            );
        """)
        # seed 默认用户档案（id=1），保证 preview 能合并档案字段
        now = time.time()
        conn.execute(
            """INSERT OR IGNORE INTO user_profiles
               (id, name, department, employee_no, phone, email,
                bank_name, bank_account, account_name,
                default_approver, default_cost_center, created_at, updated_at)
               VALUES (1,?,?,?,?,?,?,?,?,?,?,?,?)""",
            ("张三", "技术部", "E001", "13800000000", "zhangsan@example.com",
             "招商银行", "6222000012345678888", "张三", "李四", "研发中心", now, now),
        )
        conn.commit()
    finally:
        conn.close()


# ── 用户档案 ─────────────────────────────────────────

def get_user_profile(user_id: int) -> dict:
    conn = _get_conn()
    try:
        row = conn.execute("SELECT * FROM user_profiles WHERE id=?", (user_id,)).fetchone()
        return _row_dict(row)
    finally:
        conn.close()


def create_user_profile(data: dict) -> dict:
    cols = [c for c in PROFILE_COLUMNS if c in data]
    now = time.time()
    all_cols = cols + ["created_at", "updated_at"]
    values = [data[c] for c in cols] + [now, now]
    placeholders = ", ".join("?" for _ in all_cols)
    conn = _get_conn()
    try:
        cur = conn.execute(
            f"INSERT INTO user_profiles ({', '.join(all_cols)}) VALUES ({placeholders})",
            values,
        )
        conn.commit()
        return get_user_profile(cur.lastrowid)
    finally:
        conn.close()


def update_user_profile(user_id: int, data: dict) -> dict:
    """更新档案；不存在则创建（upsert）。"""
    fields = {k: v for k, v in data.items() if k in PROFILE_COLUMNS}
    now = time.time()
    conn = _get_conn()
    try:
        exists = conn.execute("SELECT id FROM user_profiles WHERE id=?", (user_id,)).fetchone()
        if exists:
            if fields:
                set_clause = ", ".join(f"{k}=?" for k in fields)
                conn.execute(
                    f"UPDATE user_profiles SET {set_clause}, updated_at=? WHERE id=?",
                    list(fields.values()) + [now, user_id],
                )
            conn.commit()
        else:
            cols = list(fields.keys()) + ["created_at", "updated_at"]
            vals = list(fields.values()) + [now, now]
            placeholders = ", ".join("?" for _ in cols)
            conn.execute(
                f"INSERT INTO user_profiles (id, {', '.join(cols)}) VALUES (?, {placeholders})",
                [user_id] + vals,
            )
            conn.commit()
    finally:
        conn.close()
    return get_user_profile(user_id)


# ── 模板 ─────────────────────────────────────────────

def create_template(data: dict) -> dict:
    now = time.time()
    record = {
        "name": data.get("name"),
        "description": data.get("description"),
        "module": data.get("module", "reimbursement"),
        "scenario_type": data.get("scenario_type"),
        "file_path": data.get("file_path"),
        "is_active": 1 if data.get("is_active", True) else 0,
        "created_at": now,
    }
    cols = list(record.keys())
    placeholders = ", ".join("?" for _ in cols)
    conn = _get_conn()
    try:
        cur = conn.execute(
            f"INSERT INTO templates ({', '.join(cols)}) VALUES ({placeholders})",
            list(record.values()),
        )
        conn.commit()
        return get_template(cur.lastrowid)
    finally:
        conn.close()


def list_templates(scenario_type: str = None, include_inactive: bool = False) -> list:
    sql = "SELECT * FROM templates WHERE 1=1"
    params = []
    if not include_inactive:
        sql += " AND is_active=1"
    if scenario_type:
        sql += " AND scenario_type=?"
        params.append(scenario_type)
    sql += " ORDER BY created_at DESC"
    conn = _get_conn()
    try:
        rows = conn.execute(sql, params).fetchall()
        return [_row_dict(r) for r in rows]
    finally:
        conn.close()


def get_template(template_id: int) -> dict:
    conn = _get_conn()
    try:
        row = conn.execute("SELECT * FROM templates WHERE id=?", (template_id,)).fetchone()
        return _row_dict(row)
    finally:
        conn.close()


def delete_template(template_id: int) -> bool:
    conn = _get_conn()
    try:
        cur = conn.execute("DELETE FROM templates WHERE id=?", (template_id,))
        conn.commit()
        return cur.rowcount > 0
    finally:
        conn.close()


def set_template_active(template_id: int, is_active: bool) -> bool:
    conn = _get_conn()
    try:
        cur = conn.execute(
            "UPDATE templates SET is_active=? WHERE id=?",
            (1 if is_active else 0, template_id),
        )
        conn.commit()
        return cur.rowcount > 0
    finally:
        conn.close()


# ── 模板字段 ─────────────────────────────────────────

def replace_template_fields(template_id: int, fields: list) -> list:
    """覆盖式重写某模板的字段配置。fields: list[dict]。"""
    conn = _get_conn()
    try:
        conn.execute("DELETE FROM template_fields WHERE template_id=?", (template_id,))
        now = time.time()
        for idx, f in enumerate(fields):
            options = f.get("options")
            conn.execute(
                """INSERT INTO template_fields
                   (template_id, field_key, field_label, placeholder, required,
                    source_type, field_type, options, sort_order, created_at)
                   VALUES (?,?,?,?,?,?,?,?,?,?)""",
                (
                    template_id,
                    f.get("field_key"),
                    f.get("field_label", f.get("field_key")),
                    f.get("placeholder") or "{{%s}}" % f.get("field_key", ""),
                    1 if f.get("required") else 0,
                    f.get("source_type", "manual"),
                    f.get("field_type", "text"),
                    json.dumps(options, ensure_ascii=False) if options else None,
                    f.get("sort_order", idx),
                    now,
                ),
            )
        conn.commit()
    finally:
        conn.close()
    return list_template_fields(template_id)


def list_template_fields(template_id: int) -> list:
    conn = _get_conn()
    try:
        rows = conn.execute(
            "SELECT * FROM template_fields WHERE template_id=? ORDER BY sort_order",
            (template_id,),
        ).fetchall()
        result = []
        for r in rows:
            d = _row_dict(r)
            # options JSON 字符串 → list
            if d.get("options") and isinstance(d["options"], str):
                try:
                    d["options"] = json.loads(d["options"])
                except (json.JSONDecodeError, ValueError):
                    d["options"] = None
            result.append(d)
        return result
    finally:
        conn.close()


# ── 报销任务 ─────────────────────────────────────────

def create_task(data: dict) -> dict:
    now = time.time()
    template_ids = data.get("template_ids")
    record = {
        "user_id": data.get("user_id", 1),
        "template_id": data.get("template_id"),
        "template_ids": json.dumps(template_ids, ensure_ascii=False) if template_ids else None,
        "scenario_type": data.get("scenario_type"),
        "status": data.get("status", "draft"),
        "stage": data.get("stage", "template_selected"),
        "created_at": now,
        "updated_at": now,
    }
    cols = list(record.keys())
    placeholders = ", ".join("?" for _ in cols)
    conn = _get_conn()
    try:
        cur = conn.execute(
            f"INSERT INTO reimbursement_tasks ({', '.join(cols)}) VALUES ({placeholders})",
            list(record.values()),
        )
        conn.commit()
        return get_task(cur.lastrowid)
    finally:
        conn.close()


def get_task(task_id: int) -> dict:
    conn = _get_conn()
    try:
        row = conn.execute("SELECT * FROM reimbursement_tasks WHERE id=?", (task_id,)).fetchone()
        d = _row_dict(row)
        if d and d.get("template_ids") and isinstance(d["template_ids"], str):
            try:
                d["template_ids"] = json.loads(d["template_ids"])
            except (json.JSONDecodeError, ValueError):
                pass
        return d
    finally:
        conn.close()


def update_task_stage(task_id: int, stage: str, status: str = None) -> dict:
    now = time.time()
    conn = _get_conn()
    try:
        if status:
            conn.execute(
                "UPDATE reimbursement_tasks SET stage=?, status=?, updated_at=? WHERE id=?",
                (stage, status, now, task_id),
            )
        else:
            conn.execute(
                "UPDATE reimbursement_tasks SET stage=?, updated_at=? WHERE id=?",
                (stage, now, task_id),
            )
        conn.commit()
    finally:
        conn.close()
    return get_task(task_id)


# ── 材料 ─────────────────────────────────────────────

def create_material(data: dict) -> dict:
    now = time.time()
    record = {
        "task_id": data.get("task_id"),
        "user_id": data.get("user_id", 1),
        "file_name": data.get("file_name"),
        "file_path": data.get("file_path"),
        "material_type": data.get("material_type"),
        "ocr_text": data.get("ocr_text"),
        "confidence": data.get("confidence"),
        "created_at": now,
    }
    cols = list(record.keys())
    placeholders = ", ".join("?" for _ in cols)
    conn = _get_conn()
    try:
        cur = conn.execute(
            f"INSERT INTO materials ({', '.join(cols)}) VALUES ({placeholders})",
            list(record.values()),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM materials WHERE id=?", (cur.lastrowid,)).fetchone()
        return _row_dict(row)
    finally:
        conn.close()


def list_materials_by_ids(ids: list) -> list:
    if not ids:
        return []
    placeholders = ", ".join("?" for _ in ids)
    conn = _get_conn()
    try:
        rows = conn.execute(
            f"SELECT * FROM materials WHERE id IN ({placeholders})", ids
        ).fetchall()
        return [_row_dict(r) for r in rows]
    finally:
        conn.close()


def list_materials_by_task(task_id: int) -> list:
    conn = _get_conn()
    try:
        rows = conn.execute(
            "SELECT * FROM materials WHERE task_id=? ORDER BY created_at", (task_id,)
        ).fetchall()
        return [_row_dict(r) for r in rows]
    finally:
        conn.close()


# ── 抽取字段 ─────────────────────────────────────────

def save_extracted_fields(task_id: int, fields: list) -> None:
    conn = _get_conn()
    try:
        conn.execute("DELETE FROM extracted_fields WHERE task_id=?", (task_id,))
        now = time.time()
        for f in fields:
            conn.execute(
                """INSERT INTO extracted_fields
                   (task_id, field_key, field_value, source, status, confidence, evidence, created_at)
                   VALUES (?,?,?,?,?,?,?,?)""",
                (
                    task_id,
                    f.get("field_key"),
                    str(f.get("value", "") or ""),
                    f.get("source", "manual"),
                    f.get("status", "confirmed"),
                    f.get("confidence"),
                    f.get("evidence"),
                    now,
                ),
            )
        conn.commit()
    finally:
        conn.close()


def list_extracted_fields(task_id: int) -> list:
    conn = _get_conn()
    try:
        rows = conn.execute(
            "SELECT * FROM extracted_fields WHERE task_id=?", (task_id,)
        ).fetchall()
        return [_row_dict(r) for r in rows]
    finally:
        conn.close()


# ── 生成文件 ─────────────────────────────────────────

def create_generated_file(data: dict) -> dict:
    now = time.time()
    record = {
        "task_id": data.get("task_id"),
        "file_name": data.get("file_name"),
        "file_path": data.get("file_path"),
        "file_type": data.get("file_type", "docx"),
        "created_at": now,
    }
    cols = list(record.keys())
    placeholders = ", ".join("?" for _ in cols)
    conn = _get_conn()
    try:
        cur = conn.execute(
            f"INSERT INTO generated_files ({', '.join(cols)}) VALUES ({placeholders})",
            list(record.values()),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM generated_files WHERE id=?", (cur.lastrowid,)).fetchone()
        return _row_dict(row)
    finally:
        conn.close()


def get_generated_file(file_id: int) -> dict:
    conn = _get_conn()
    try:
        row = conn.execute("SELECT * FROM generated_files WHERE id=?", (file_id,)).fetchone()
        return _row_dict(row)
    finally:
        conn.close()


def list_generated_files(task_id: int) -> list:
    conn = _get_conn()
    try:
        rows = conn.execute(
            "SELECT * FROM generated_files WHERE task_id=? ORDER BY created_at", (task_id,)
        ).fetchall()
        return [_row_dict(r) for r in rows]
    finally:
        conn.close()


# ── 操作日志 ─────────────────────────────────────────

def log_operation(user_id: int, task_id: int, action: str, detail: str = None) -> None:
    conn = _get_conn()
    try:
        conn.execute(
            "INSERT INTO operation_logs (user_id, task_id, action, detail, created_at) VALUES (?,?,?,?,?)",
            (user_id, task_id, action, detail, time.time()),
        )
        conn.commit()
    finally:
        conn.close()


# ── 历史记录 ─────────────────────────────────────────

def list_history(user_id: int = 1, limit: int = 20, offset: int = 0) -> dict:
    conn = _get_conn()
    try:
        rows = conn.execute(
            """SELECT t.*,
                      (SELECT COUNT(*) FROM generated_files g WHERE g.task_id = t.id) AS file_count
               FROM reimbursement_tasks t
               WHERE t.user_id = ?
               ORDER BY t.created_at DESC
               LIMIT ? OFFSET ?""",
            (user_id, limit, offset),
        ).fetchall()
        items = []
        for r in rows:
            d = _row_dict(r)
            items.append({
                "task_id": d["id"],
                "scenario_type": d.get("scenario_type"),
                "status": d.get("status"),
                "stage": d.get("stage"),
                "created_at": d.get("created_at"),
                "updated_at": d.get("updated_at"),
                "file_count": d.get("file_count", 0),
            })
        total = conn.execute(
            "SELECT COUNT(*) FROM reimbursement_tasks WHERE user_id=?", (user_id,)
        ).fetchone()[0]
        return {"total": total, "items": items}
    finally:
        conn.close()
