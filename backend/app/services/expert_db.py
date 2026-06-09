"""
Expert Database — SQLite-backed graph storage for expert profiles.

Data model:
  - nodes: person, skill, org, project, education
  - edges: typed directed relationships between nodes
  - FTS5 full-text search on node labels and properties
"""

import json
import sqlite3
import uuid
import time
import os

DB_PATH = os.environ.get("EXPERT_DB_PATH", os.path.join(os.path.dirname(__file__), "..", "..", "data", "expert.db"))


def _get_conn() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("PRAGMA foreign_keys=ON")
    return conn


def init_db():
    """Create tables if they don't exist."""
    os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
    conn = _get_conn()
    conn.executescript("""
        CREATE TABLE IF NOT EXISTS nodes (
            id TEXT PRIMARY KEY,
            type TEXT NOT NULL,
            label TEXT NOT NULL,
            properties TEXT NOT NULL DEFAULT '{}',
            created_at REAL NOT NULL,
            updated_at REAL NOT NULL
        );

        CREATE TABLE IF NOT EXISTS edges (
            id TEXT PRIMARY KEY,
            source_id TEXT NOT NULL,
            target_id TEXT NOT NULL,
            type TEXT NOT NULL,
            properties TEXT NOT NULL DEFAULT '{}',
            weight REAL DEFAULT 1.0,
            FOREIGN KEY (source_id) REFERENCES nodes(id) ON DELETE CASCADE,
            FOREIGN KEY (target_id) REFERENCES nodes(id) ON DELETE CASCADE
        );

        CREATE INDEX IF NOT EXISTS idx_nodes_type ON nodes(type);
        CREATE INDEX IF NOT EXISTS idx_nodes_label ON nodes(label);
        CREATE INDEX IF NOT EXISTS idx_edges_source ON edges(source_id);
        CREATE INDEX IF NOT EXISTS idx_edges_target ON edges(target_id);
        CREATE INDEX IF NOT EXISTS idx_edges_type ON edges(type);

        CREATE VIRTUAL TABLE IF NOT EXISTS nodes_fts USING fts5(
            label,
            properties,
            content='nodes',
            content_rowid='rowid'
        );

        CREATE TRIGGER IF NOT EXISTS nodes_ai AFTER INSERT ON nodes BEGIN
            INSERT INTO nodes_fts(rowid, label, properties)
            VALUES (new.rowid, new.label, new.properties);
        END;

        CREATE TRIGGER IF NOT EXISTS nodes_ad AFTER DELETE ON nodes BEGIN
            INSERT INTO nodes_fts(nodes_fts, rowid, label, properties)
            VALUES ('delete', old.rowid, old.label, old.properties);
        END;

        CREATE TRIGGER IF NOT EXISTS nodes_au AFTER UPDATE ON nodes BEGIN
            INSERT INTO nodes_fts(nodes_fts, rowid, label, properties)
            VALUES ('delete', old.rowid, old.label, old.properties);
            INSERT INTO nodes_fts(rowid, label, properties)
            VALUES (new.rowid, new.label, new.properties);
        END;
    """)
    conn.commit()
    conn.close()


# ── Node CRUD ──────────────────────────────────────────────────────────

def create_node(node_type: str, label: str, properties: dict = None) -> dict:
    """Create a node. If a node with the same type+label exists, return it instead (dedup)."""
    now = time.time()
    props = json.dumps(properties or {}, ensure_ascii=False)

    conn = _get_conn()
    try:
        existing = conn.execute(
            "SELECT * FROM nodes WHERE type=? AND label=?", (node_type, label)
        ).fetchone()
        if existing:
            return dict(existing)

        node_id = str(uuid.uuid4())
        conn.execute(
            "INSERT INTO nodes (id, type, label, properties, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
            (node_id, node_type, label, props, now, now),
        )
        conn.commit()
        return {"id": node_id, "type": node_type, "label": label, "properties": properties or {}, "created_at": now, "updated_at": now}
    finally:
        conn.close()


def get_node(node_id: str) -> dict | None:
    conn = _get_conn()
    try:
        row = conn.execute("SELECT * FROM nodes WHERE id=?", (node_id,)).fetchone()
        if not row:
            return None
        result = dict(row)
        result["properties"] = json.loads(result["properties"])
        return result
    finally:
        conn.close()


def update_node(node_id: str, label: str = None, properties: dict = None) -> dict | None:
    conn = _get_conn()
    try:
        existing = conn.execute("SELECT * FROM nodes WHERE id=?", (node_id,)).fetchone()
        if not existing:
            return None

        new_label = label if label is not None else existing["label"]
        new_props = json.dumps(properties if properties is not None else json.loads(existing["properties"]), ensure_ascii=False)
        now = time.time()

        conn.execute(
            "UPDATE nodes SET label=?, properties=?, updated_at=? WHERE id=?",
            (new_label, new_props, now, node_id),
        )
        conn.commit()
        result = dict(conn.execute("SELECT * FROM nodes WHERE id=?", (node_id,)).fetchone())
        result["properties"] = json.loads(result["properties"])
        return result
    finally:
        conn.close()


def delete_node(node_id: str) -> bool:
    conn = _get_conn()
    try:
        cursor = conn.execute("DELETE FROM nodes WHERE id=?", (node_id,))
        conn.commit()
        return cursor.rowcount > 0
    finally:
        conn.close()


def list_nodes(node_type: str = None, limit: int = 200, offset: int = 0) -> list[dict]:
    conn = _get_conn()
    try:
        if node_type:
            rows = conn.execute(
                "SELECT * FROM nodes WHERE type=? ORDER BY updated_at DESC LIMIT ? OFFSET ?",
                (node_type, limit, offset),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM nodes ORDER BY updated_at DESC LIMIT ? OFFSET ?",
                (limit, offset),
            ).fetchall()
        return [_row_to_dict(r) for r in rows]
    finally:
        conn.close()


def count_nodes(node_type: str = None) -> int:
    conn = _get_conn()
    try:
        if node_type:
            row = conn.execute("SELECT COUNT(*) as c FROM nodes WHERE type=?", (node_type,)).fetchone()
        else:
            row = conn.execute("SELECT COUNT(*) as c FROM nodes").fetchone()
        return row["c"]
    finally:
        conn.close()


# ── Edge CRUD ──────────────────────────────────────────────────────────

def create_edge(source_id: str, target_id: str, edge_type: str, properties: dict = None, weight: float = 1.0) -> dict:
    now = time.time()
    props = json.dumps(properties or {}, ensure_ascii=False)
    edge_id = str(uuid.uuid4())

    conn = _get_conn()
    try:
        # Avoid duplicate edges
        existing = conn.execute(
            "SELECT id FROM edges WHERE source_id=? AND target_id=? AND type=?",
            (source_id, target_id, edge_type),
        ).fetchone()
        if existing:
            return {"id": existing["id"], "source_id": source_id, "target_id": target_id, "type": edge_type}

        conn.execute(
            "INSERT INTO edges (id, source_id, target_id, type, properties, weight) VALUES (?, ?, ?, ?, ?, ?)",
            (edge_id, source_id, target_id, edge_type, props, weight),
        )
        conn.commit()
        return {"id": edge_id, "source_id": source_id, "target_id": target_id, "type": edge_type, "properties": properties or {}, "weight": weight}
    finally:
        conn.close()


def delete_edge(edge_id: str) -> bool:
    conn = _get_conn()
    try:
        cursor = conn.execute("DELETE FROM edges WHERE id=?", (edge_id,))
        conn.commit()
        return cursor.rowcount > 0
    finally:
        conn.close()


def get_node_edges(node_id: str) -> list[dict]:
    conn = _get_conn()
    try:
        rows = conn.execute(
            "SELECT * FROM edges WHERE source_id=? OR target_id=?",
            (node_id, node_id),
        ).fetchall()
        return [_row_to_dict(r) for r in rows]
    finally:
        conn.close()


# ── Graph Query ────────────────────────────────────────────────────────

def get_full_graph() -> dict:
    """Return all nodes and edges for visualization."""
    conn = _get_conn()
    try:
        nodes = [_row_to_dict(r) for r in conn.execute("SELECT * FROM nodes ORDER BY type, label").fetchall()]
        edges = [_row_to_dict(r) for r in conn.execute("SELECT * FROM edges").fetchall()]
        return {"nodes": nodes, "edges": edges}
    finally:
        conn.close()


def get_graph_stats() -> dict:
    """Return summary statistics."""
    conn = _get_conn()
    try:
        nodes_by_type = {}
        for row in conn.execute("SELECT type, COUNT(*) as c FROM nodes GROUP BY type").fetchall():
            nodes_by_type[row["type"]] = row["c"]

        edges_by_type = {}
        for row in conn.execute("SELECT type, COUNT(*) as c FROM edges GROUP BY type").fetchall():
            edges_by_type[row["type"]] = row["c"]

        return {
            "total_nodes": sum(nodes_by_type.values()),
            "total_edges": sum(edges_by_type.values()),
            "nodes_by_type": nodes_by_type,
            "edges_by_type": edges_by_type,
        }
    finally:
        conn.close()


# ── Search ─────────────────────────────────────────────────────────────

def search_nodes(query: str, node_type: str = None, limit: int = 20) -> list[dict]:
    conn = _get_conn()
    try:
        escaped = query.replace('"', '""')
        fts_query = f'"{escaped}"'
        sql = """
            SELECT n.* FROM nodes n
            JOIN nodes_fts f ON n.rowid = f.rowid
            WHERE nodes_fts MATCH ?
        """
        params: list = [fts_query]
        if node_type:
            sql += " AND n.type=?"
            params.append(node_type)
        sql += " ORDER BY rank LIMIT ?"
        params.append(limit)

        rows = conn.execute(sql, params).fetchall()
        return [_row_to_dict(r) for r in rows]
    finally:
        conn.close()


# ── Graph Serialization for LLM Context ────────────────────────────────

def serialize_graph_for_llm(focus_type: str = None) -> str:
    """Serialize graph data into a readable text summary for LLM context."""
    conn = _get_conn()
    try:
        lines = []

        # Stats
        stats = get_graph_stats()
        lines.append(f"=== 专家库概览 ===")
        lines.append(f"总人数: {stats['nodes_by_type'].get('person', 0)}")
        lines.append(f"总技能: {stats['nodes_by_type'].get('skill', 0)}")
        lines.append(f"总机构: {stats['nodes_by_type'].get('org', 0)}")
        lines.append(f"总项目: {stats['nodes_by_type'].get('project', 0)}")
        lines.append(f"总教育: {stats['nodes_by_type'].get('education', 0)}")
        lines.append("")

        # Person nodes with their connections — single JOIN query
        triples = conn.execute(
            "SELECT p.id as person_id, p.label as person_label, p.properties as person_props, "
            "  e.type as edge_type, n.label as target_label, n.type as target_type "
            "FROM nodes p "
            "LEFT JOIN edges e ON (e.source_id = p.id OR e.target_id = p.id) "
            "LEFT JOIN nodes n ON (CASE WHEN e.source_id = p.id THEN e.target_id ELSE e.source_id END) = n.id "
            "WHERE p.type = 'person' "
            "ORDER BY p.label"
        ).fetchall()

        # Group edges by person_id
        from collections import OrderedDict
        person_map = OrderedDict()
        for row in triples:
            pid = row["person_id"]
            if pid not in person_map:
                person_map[pid] = {
                    "label": row["person_label"],
                    "properties": row["person_props"],
                    "edges": [],
                }
            if row["edge_type"] is not None and row["target_type"] != "person":
                person_map[pid]["edges"].append({
                    "type": row["edge_type"],
                    "target_label": row["target_label"],
                })

        for pid, info in person_map.items():
            props = json.loads(info["properties"])
            lines.append(f"--- 人物: {info['label']} ---")
            for key, val in props.items():
                if val:
                    lines.append(f"  {key}: {val}")
            for e in info["edges"]:
                lines.append(f"  [{e['type']}] {e['target_label']}")
            lines.append("")

        return "\n".join(lines)
    finally:
        conn.close()


def serialize_persons_brief() -> str:
    """Compact person listing for search/match operations."""
    conn = _get_conn()
    try:
        # Single JOIN query instead of N+1
        triples = conn.execute(
            "SELECT p.id as person_id, p.label as person_label, p.properties as person_props, "
            "  e.type as edge_type, n.label as target_label "
            "FROM nodes p "
            "LEFT JOIN edges e ON (e.source_id = p.id OR e.target_id = p.id) "
            "LEFT JOIN nodes n ON (CASE WHEN e.source_id = p.id THEN e.target_id ELSE e.source_id END) = n.id "
            "WHERE p.type = 'person' "
            "ORDER BY p.label"
        ).fetchall()

        from collections import OrderedDict
        person_map = OrderedDict()
        for row in triples:
            pid = row["person_id"]
            if pid not in person_map:
                person_map[pid] = {
                    "label": row["person_label"],
                    "properties": row["person_props"],
                    "edges": [],
                }
            if row["edge_type"] is not None and row["target_label"] is not None:
                person_map[pid]["edges"].append({
                    "type": row["edge_type"],
                    "target_label": row["target_label"],
                })

        lines = []
        for pid, info in person_map.items():
            props = json.loads(info["properties"])
            skills = [e["target_label"] for e in info["edges"] if e["type"] == "HAS_SKILL"]
            orgs = [e["target_label"] for e in info["edges"] if e["type"] == "BELONGS_TO"]

            person_info = f"[{pid}] {info['label']}"
            if props.get("title"):
                person_info += f" | 职务: {props['title']}"
            if props.get("techDomain"):
                person_info += f" | 领域: {props['techDomain']}"
            if orgs:
                person_info += f" | 单位: {', '.join(orgs)}"
            if skills:
                person_info += f" | 技能: {', '.join(skills[:10])}"
            if props.get("researchFocus"):
                person_info += f" | 研究方向: {props['researchFocus']}"
            if props.get("achievements"):
                person_info += f" | 成果: {props['achievements'][:100]}"
            lines.append(person_info)

        return "\n".join(lines)
    finally:
        conn.close()


# ── Graph Analytics ─────────────────────────────────────────────────────

def get_neighbors(node_id: str, depth: int = 1) -> dict:
    """BFS: get subgraph within N hops of a node."""
    conn = _get_conn()
    try:
        visited_nodes = {node_id}
        visited_edges = set()
        current_level = {node_id}

        for _ in range(depth):
            next_level = set()
            for nid in current_level:
                edges = conn.execute(
                    "SELECT * FROM edges WHERE source_id=? OR target_id=?",
                    (nid, nid),
                ).fetchall()
                for e in edges:
                    eid = e["id"]
                    if eid not in visited_edges:
                        visited_edges.add(eid)
                        other = e["target_id"] if e["source_id"] == nid else e["source_id"]
                        if other not in visited_nodes:
                            visited_nodes.add(other)
                            next_level.add(other)
            current_level = next_level

        node_list = list(visited_nodes)
        edge_list = list(visited_edges)
        nodes = [_row_to_dict(r) for r in conn.execute(
            f"SELECT * FROM nodes WHERE id IN ({','.join('?' * len(node_list))})", node_list
        ).fetchall()]
        edges = [_row_to_dict(r) for r in conn.execute(
            f"SELECT * FROM edges WHERE id IN ({','.join('?' * len(edge_list))})", edge_list
        ).fetchall()]
        return {"nodes": nodes, "edges": edges}
    finally:
        conn.close()


def find_shortest_path(from_id: str, to_id: str) -> list[str]:
    """BFS shortest path between two nodes. Returns list of node IDs, or empty if no path."""
    conn = _get_conn()
    try:
        if from_id == to_id:
            return [from_id]

        queue = [from_id]
        visited = {from_id}
        parent = {from_id: None}

        while queue:
            current = queue.pop(0)
            edges = conn.execute(
                "SELECT source_id, target_id FROM edges WHERE source_id=? OR target_id=?",
                (current, current),
            ).fetchall()
            for e in edges:
                neighbor = e["target_id"] if e["source_id"] == current else e["source_id"]
                if neighbor not in visited:
                    visited.add(neighbor)
                    parent[neighbor] = current
                    if neighbor == to_id:
                        path = []
                        node = to_id
                        while node is not None:
                            path.append(node)
                            node = parent[node]
                        return list(reversed(path))
                    queue.append(neighbor)
        return []
    finally:
        conn.close()


def get_skill_experts(skill_name: str) -> list[dict]:
    """Reverse lookup: all experts who have a specific skill."""
    conn = _get_conn()
    try:
        skill = conn.execute("SELECT * FROM nodes WHERE type='skill' AND label=?", (skill_name,)).fetchone()
        if not skill:
            return []
        rows = conn.execute(
            "SELECT n.* FROM nodes n "
            "JOIN edges e ON e.source_id = n.id "
            "WHERE e.target_id = ? AND e.type = 'HAS_SKILL' AND n.type = 'person'",
            (skill["id"],),
        ).fetchall()
        return [_row_to_dict(r) for r in rows]
    finally:
        conn.close()


def get_graph_centrality() -> list[dict]:
    """Compute degree centrality for person nodes. Returns sorted by degree descending."""
    conn = _get_conn()
    try:
        rows = conn.execute(
            "SELECT n.id, n.label, n.properties, COUNT(e.id) as degree "
            "FROM nodes n "
            "LEFT JOIN edges e ON (e.source_id = n.id OR e.target_id = n.id) "
            "WHERE n.type = 'person' "
            "GROUP BY n.id "
            "ORDER BY degree DESC",
        ).fetchall()
        return [
            {"id": r["id"], "label": r["label"], "degree": r["degree"],
             "properties": json.loads(r["properties"])}
            for r in rows
        ]
    finally:
        conn.close()


def get_communities() -> list[list[str]]:
    """Simple connected component detection. Returns list of node ID groups."""
    conn = _get_conn()
    try:
        all_nodes = [r["id"] for r in conn.execute("SELECT id FROM nodes").fetchall()]
        edges = conn.execute("SELECT source_id, target_id FROM edges").fetchall()

        adj = {nid: set() for nid in all_nodes}
        for e in edges:
            if e["source_id"] in adj:
                adj[e["source_id"]].add(e["target_id"])
            if e["target_id"] in adj:
                adj[e["target_id"]].add(e["source_id"])

        visited = set()
        communities = []
        for node in all_nodes:
            if node in visited:
                continue
            community = []
            queue = [node]
            visited.add(node)
            while queue:
                current = queue.pop(0)
                community.append(current)
                for neighbor in adj.get(current, set()):
                    if neighbor not in visited:
                        visited.add(neighbor)
                        queue.append(neighbor)
            if len(community) > 1:
                communities.append(community)
        return communities
    finally:
        conn.close()


# ── Helpers ────────────────────────────────────────────────────────────

def _row_to_dict(row: sqlite3.Row) -> dict:
    result = dict(row)
    if "properties" in result and isinstance(result["properties"], str):
        result["properties"] = json.loads(result["properties"])
    return result
