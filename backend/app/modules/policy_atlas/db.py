"""制度全景数据层（SQLite）。

表：policy（制度）、policy_relation（关系）、policy_process（业务流程）、policy_analysis（AI 分析缓存）。
Flask 多线程下采用「每次调用新建连接 + 写操作加锁」的简单线程安全方案。
"""

import os
import json
import sqlite3
import threading
import uuid
from datetime import datetime

from . import constants as C

DB_PATH = os.getenv(
    "POLICY_ATLAS_DB_PATH",
    os.path.join(os.path.dirname(__file__), "..", "..", "..", "data", "policy_atlas.db"),
)
DB_PATH = os.path.abspath(DB_PATH)

_lock = threading.Lock()


# ── 连接 ────────────────────────────────────────────────────────────────
def _conn() -> sqlite3.Connection:
    c = sqlite3.connect(DB_PATH)
    c.row_factory = sqlite3.Row
    c.execute("PRAGMA foreign_keys = ON")
    return c


def _now() -> int:
    return int(datetime.now().timestamp())


def _uuid() -> str:
    return "p_" + uuid.uuid4().hex[:10]


# ── 初始化 ──────────────────────────────────────────────────────────────
def init_db():
    os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
    with _conn() as c:
        c.executescript(
            """
            CREATE TABLE IF NOT EXISTS policy (
                id TEXT PRIMARY KEY,
                code TEXT,
                title TEXT NOT NULL,
                category TEXT,
                level TEXT,
                department TEXT,
                version TEXT,
                effective_date TEXT,
                expire_date TEXT,
                status TEXT,
                keywords TEXT,
                summary TEXT,
                parent_id TEXT,
                content_ref TEXT,
                created_at INTEGER,
                updated_at INTEGER
            );
            CREATE INDEX IF NOT EXISTS idx_policy_category ON policy(category);
            CREATE INDEX IF NOT EXISTS idx_policy_level ON policy(level);
            CREATE INDEX IF NOT EXISTS idx_policy_status ON policy(status);
            CREATE INDEX IF NOT EXISTS idx_policy_parent ON policy(parent_id);

            CREATE TABLE IF NOT EXISTS policy_relation (
                id TEXT PRIMARY KEY,
                source_id TEXT NOT NULL,
                target_id TEXT NOT NULL,
                type TEXT NOT NULL,
                note TEXT,
                weight REAL DEFAULT 1,
                FOREIGN KEY (source_id) REFERENCES policy(id) ON DELETE CASCADE,
                FOREIGN KEY (target_id) REFERENCES policy(id) ON DELETE CASCADE
            );
            CREATE INDEX IF NOT EXISTS idx_rel_source ON policy_relation(source_id);
            CREATE INDEX IF NOT EXISTS idx_rel_target ON policy_relation(target_id);

            CREATE TABLE IF NOT EXISTS policy_process (
                id TEXT PRIMARY KEY,
                policy_id TEXT,
                name TEXT NOT NULL,
                mermaid TEXT,
                trigger TEXT,
                roles TEXT,
                steps_json TEXT,
                FOREIGN KEY (policy_id) REFERENCES policy(id) ON DELETE SET NULL
            );

            CREATE TABLE IF NOT EXISTS policy_analysis (
                id TEXT PRIMARY KEY,
                kind TEXT,
                result_json TEXT,
                created_at INTEGER
            );
            """
        )


# ── 序列化 ──────────────────────────────────────────────────────────────
def _row_to_policy(row: sqlite3.Row) -> dict:
    return {
        "id": row["id"],
        "code": row["code"],
        "title": row["title"],
        "category": row["category"],
        "level": row["level"],
        "levelLabel": C.LEVEL_LABELS.get(row["level"], row["level"]),
        "department": row["department"],
        "version": row["version"],
        "effectiveDate": row["effective_date"],
        "expireDate": row["expire_date"],
        "status": row["status"],
        "statusLabel": C.STATUS_LABELS.get(row["status"], row["status"]),
        "keywords": [k for k in (row["keywords"] or "").split(",") if k],
        "summary": row["summary"],
        "parentId": row["parent_id"],
        "contentRef": row["content_ref"],
        "createdAt": row["created_at"],
        "updatedAt": row["updated_at"],
    }


def _row_to_relation(row: sqlite3.Row) -> dict:
    return {
        "id": row["id"],
        "source": row["source_id"],
        "target": row["target_id"],
        "type": row["type"],
        "typeLabel": C.RELATION_LABELS.get(row["type"], row["type"]),
        "note": row["note"],
        "weight": row["weight"],
    }


def _row_to_process(row: sqlite3.Row) -> dict:
    return {
        "id": row["id"],
        "policyId": row["policy_id"],
        "name": row["name"],
        "mermaid": row["mermaid"],
        "trigger": row["trigger"],
        "roles": [r for r in (row["roles"] or "").split(",") if r],
        "steps": json.loads(row["steps_json"]) if row["steps_json"] else [],
    }


# ── 制度 CRUD ───────────────────────────────────────────────────────────
def list_policies(category=None, level=None, status=None, q=None) -> list[dict]:
    sql = "SELECT * FROM policy WHERE 1=1"
    args = []
    if category:
        sql += " AND category = ?"
        args.append(category)
    if level:
        sql += " AND level = ?"
        args.append(level)
    if status:
        sql += " AND status = ?"
        args.append(status)
    if q:
        sql += " AND (title LIKE ? OR keywords LIKE ? OR summary LIKE ? OR code LIKE ?)"
        kw = f"%{q}%"
        args += [kw, kw, kw, kw]
    sql += " ORDER BY level, category, effective_date DESC"
    with _conn() as c:
        rows = c.execute(sql, args).fetchall()
    return [_row_to_policy(r) for r in rows]


def get_policy(pid: str) -> dict | None:
    with _conn() as c:
        row = c.execute("SELECT * FROM policy WHERE id = ?", (pid,)).fetchone()
        if not row:
            return None
        policy = _row_to_policy(row)
        relations = c.execute(
            "SELECT * FROM policy_relation WHERE source_id = ? OR target_id = ?",
            (pid, pid),
        ).fetchall()
        policy["relations"] = [_row_to_relation(r) for r in relations]
        processes = c.execute(
            "SELECT * FROM policy_process WHERE policy_id = ?", (pid,)
        ).fetchall()
        policy["processes"] = [_row_to_process(r) for r in processes]
        return policy


def create_policy(data: dict) -> dict:
    pid = data.get("id") or _uuid()
    now = _now()
    with _lock, _conn() as c:
        c.execute(
            """INSERT INTO policy
               (id, code, title, category, level, department, version,
                effective_date, expire_date, status, keywords, summary,
                parent_id, content_ref, created_at, updated_at)
               VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
            (
                pid,
                data.get("code"),
                data.get("title", "未命名制度"),
                data.get("category"),
                data.get("level", "specific"),
                data.get("department"),
                data.get("version"),
                data.get("effectiveDate") or data.get("effective_date"),
                data.get("expireDate") or data.get("expire_date"),
                data.get("status", "draft"),
                ",".join(data.get("keywords", []) or []),
                data.get("summary"),
                data.get("parentId") or data.get("parent_id"),
                data.get("contentRef") or data.get("content_ref"),
                now,
                now,
            ),
        )
    return get_policy(pid)


def update_policy(pid: str, data: dict) -> dict | None:
    fields_map = {
        "code": "code",
        "title": "title",
        "category": "category",
        "level": "level",
        "department": "department",
        "version": "version",
        "effectiveDate": "effective_date",
        "expireDate": "expire_date",
        "status": "status",
        "summary": "summary",
        "parentId": "parent_id",
    }
    sets, args = [], []
    for k, col in fields_map.items():
        if k in data:
            sets.append(f"{col} = ?")
            args.append(data[k])
    if "keywords" in data:
        sets.append("keywords = ?")
        args.append(",".join(data["keywords"] or []))
    if not sets:
        return get_policy(pid)
    sets.append("updated_at = ?")
    args.append(_now())
    args.append(pid)
    with _lock, _conn() as c:
        c.execute(f"UPDATE policy SET {', '.join(sets)} WHERE id = ?", args)
    return get_policy(pid)


def delete_policy(pid: str) -> bool:
    with _lock, _conn() as c:
        cur = c.execute("DELETE FROM policy WHERE id = ?", (pid,))
        return cur.rowcount > 0


# ── 关系 ────────────────────────────────────────────────────────────────
def list_relations(relation_types=None) -> list[dict]:
    sql = "SELECT * FROM policy_relation"
    args = []
    if relation_types:
        placeholders = ",".join("?" * len(relation_types))
        sql += f" WHERE type IN ({placeholders})"
        args = list(relation_types)
    with _conn() as c:
        rows = c.execute(sql, args).fetchall()
    return [_row_to_relation(r) for r in rows]


def create_relation(data: dict) -> dict:
    rid = "r_" + uuid.uuid4().hex[:10]
    with _lock, _conn() as c:
        c.execute(
            "INSERT INTO policy_relation (id, source_id, target_id, type, note, weight) VALUES (?,?,?,?,?,?)",
            (
                rid,
                data["sourceId"] or data["source"],
                data["targetId"] or data["target"],
                data.get("type", "reference"),
                data.get("note"),
                data.get("weight", 1),
            ),
        )
    return {"id": rid, **{k: v for k, v in data.items()}}


# ── 流程 ────────────────────────────────────────────────────────────────
def list_processes(policy_id=None) -> list[dict]:
    sql = "SELECT * FROM policy_process"
    args = []
    if policy_id:
        sql += " WHERE policy_id = ?"
        args.append(policy_id)
    with _conn() as c:
        rows = c.execute(sql, args).fetchall()
    return [_row_to_process(r) for r in rows]


# ── 视图聚合 ────────────────────────────────────────────────────────────
def overview() -> dict:
    with _conn() as c:
        total = c.execute("SELECT COUNT(*) AS n FROM policy").fetchone()["n"]
        by_level = {
            r["level"]: r["n"]
            for r in c.execute(
                "SELECT level, COUNT(*) AS n FROM policy GROUP BY level"
            ).fetchall()
        }
        by_category = {
            r["category"]: r["n"]
            for r in c.execute(
                "SELECT category, COUNT(*) AS n FROM policy GROUP BY category"
            ).fetchall()
        }
        by_status = {
            r["status"]: r["n"]
            for r in c.execute(
                "SELECT status, COUNT(*) AS n FROM policy GROUP BY status"
            ).fetchall()
        }
        rel_total = c.execute("SELECT COUNT(*) AS n FROM policy_relation").fetchone()["n"]
        conflict_total = c.execute(
            "SELECT COUNT(*) AS n FROM policy_relation WHERE type = 'conflict'"
        ).fetchone()["n"]
        # 年度发布趋势（按 effective_date 年份）
        yearly = {}
        for r in c.execute("SELECT effective_date FROM policy WHERE effective_date IS NOT NULL").fetchall():
            year = (r["effective_date"] or "")[:4]
            if year.isdigit():
                yearly[year] = yearly.get(year, 0) + 1
        proc_total = c.execute("SELECT COUNT(*) AS n FROM policy_process").fetchone()["n"]

    return {
        "total": total,
        "byLevel": by_level,
        "byCategory": by_category,
        "byStatus": by_status,
        "relationTotal": rel_total,
        "conflictTotal": conflict_total,
        "processTotal": proc_total,
        "yearlyTrend": dict(sorted(yearly.items())),
    }


def hierarchy() -> dict:
    """按效力层级 + parentId 组装体系树。"""
    with _conn() as c:
        rows = c.execute(
            "SELECT * FROM policy ORDER BY level, category, title"
        ).fetchall()
    policies = [_row_to_policy(r) for r in rows]

    # 顶层按 level 分组（charter → basic → specific → guide）
    tree = []
    by_parent = {}
    for p in policies:
        by_parent.setdefault(p["parentId"], []).append(p)

    def build(parent_id):
        return [dict(p, children=build(p["id"])) for p in by_parent.get(parent_id, [])]

    # 无 parent 的作为各层级入口
    roots = [p for p in policies if not p["parentId"]]
    for root in roots:
        tree.append(dict(root, children=build(root["id"])))

    # 按层级排序
    tree.sort(key=lambda n: C.LEVEL_ORDER.get(n["level"], 99))
    return {
        "levels": [
            {"key": lvl, "label": C.LEVEL_LABELS[lvl], "color": C.LEVEL_COLORS[lvl]}
            for lvl in C.LEVELS
        ],
        "tree": tree,
    }


def graph_data(relation_types=None) -> dict:
    policies = list_policies()
    relations = list_relations(relation_types)
    nodes = [
        {
            "id": p["id"],
            "label": p["title"],
            "category": p["category"],
            "level": p["level"],
            "status": p["status"],
            "department": p["department"],
            "code": p["code"],
        }
        for p in policies
    ]
    edges = [
        {
            "source": r["source"],
            "target": r["target"],
            "type": r["type"],
            "note": r["note"],
        }
        for r in relations
    ]
    return {
        "nodes": nodes,
        "edges": edges,
        "levelColors": C.LEVEL_COLORS,
        "categoryColors": C.CATEGORY_COLORS,
        "relationColors": C.RELATION_COLORS,
    }


def matrix() -> dict:
    """治理领域 × 效力层级 矩阵，值=制度数量。"""
    policies = list_policies()
    grid = {cat: {lvl: 0 for lvl in C.LEVELS} for cat in C.CATEGORIES}
    ids = {cat: {lvl: [] for lvl in C.LEVELS} for cat in C.CATEGORIES}
    for p in policies:
        cat, lvl = p["category"], p["level"]
        if cat in grid and lvl in grid[cat]:
            grid[cat][lvl] += 1
            ids[cat][lvl].append(p["id"])
    return {
        "categories": C.CATEGORIES,
        "levels": [
            {"key": lvl, "label": C.LEVEL_LABELS[lvl]} for lvl in C.LEVELS
        ],
        "grid": grid,
        "ids": ids,
    }


def lifecycle() -> dict:
    """按生命周期状态分组（看板）。"""
    policies = list_policies()
    groups = {s: [] for s in C.STATUSES}
    for p in policies:
        if p["status"] in groups:
            groups[p["status"]].append(p)
    return {
        "statuses": [
            {"key": s, "label": C.STATUS_LABELS[s], "color": C.STATUS_COLORS[s]}
            for s in C.STATUSES
        ],
        "groups": groups,
    }


def constants_dump() -> dict:
    """前端所需的全部常量（标签/配色）。"""
    return {
        "levels": [
            {"key": lvl, "label": C.LEVEL_LABELS[lvl], "color": C.LEVEL_COLORS[lvl]}
            for lvl in C.LEVELS
        ],
        "categories": [
            {"key": cat, "label": cat, "color": C.CATEGORY_COLORS[cat]}
            for cat in C.CATEGORIES
        ],
        "statuses": [
            {"key": s, "label": C.STATUS_LABELS[s], "color": C.STATUS_COLORS[s]}
            for s in C.STATUSES
        ],
        "relationTypes": [
            {"key": rt, "label": C.RELATION_LABELS[rt], "color": C.RELATION_COLORS[rt]}
            for rt in C.RELATION_TYPES
        ],
    }


# ── AI 分析缓存 ─────────────────────────────────────────────────────────
def save_analysis(kind: str, result: dict) -> str:
    aid = "a_" + uuid.uuid4().hex[:10]
    with _lock, _conn() as c:
        c.execute(
            "INSERT INTO policy_analysis (id, kind, result_json, created_at) VALUES (?,?,?,?)",
            (aid, kind, json.dumps(result, ensure_ascii=False), _now()),
        )
    return aid


def latest_analysis(kind: str) -> dict | None:
    with _conn() as c:
        row = c.execute(
            "SELECT * FROM policy_analysis WHERE kind = ? ORDER BY created_at DESC LIMIT 1",
            (kind,),
        ).fetchone()
        if not row:
            return None
        return {
            "id": row["id"],
            "kind": row["kind"],
            "result": json.loads(row["result_json"]),
            "createdAt": row["created_at"],
        }
