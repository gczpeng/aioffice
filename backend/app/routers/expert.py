"""
Expert Database API — Flask Blueprint.

CRUD endpoints for nodes/edges, AI-powered endpoints, and import.
"""

import json
import os
import asyncio

from flask import Blueprint, request, jsonify, Response, stream_with_context
from werkzeug.utils import secure_filename

from app.helpers import make_sse_response
from app.services import expert_db
from app.services.expert_llm import (
    stream_extract_profile,
    stream_expert_chat,
    search_experts,
    match_experts,
    analyze_graph,
)

expert_bp = Blueprint("expert", __name__, url_prefix="/api/expert")


# ── Graph ──────────────────────────────────────────────────────────────

@expert_bp.route("/graph", methods=["GET"])
def get_graph():
    return jsonify(expert_db.get_full_graph())


@expert_bp.route("/stats", methods=["GET"])
def get_stats():
    return jsonify(expert_db.get_graph_stats())


# ── Node CRUD ──────────────────────────────────────────────────────────

@expert_bp.route("/nodes", methods=["GET"])
def list_nodes():
    node_type = request.args.get("type")
    try:
        limit = int(request.args.get("limit", 200))
    except (ValueError, TypeError):
        return jsonify({"detail": "limit must be an integer"}), 400
    try:
        offset = int(request.args.get("offset", 0))
    except (ValueError, TypeError):
        return jsonify({"detail": "offset must be an integer"}), 400
    limit = min(limit, 500)
    return jsonify(expert_db.list_nodes(node_type, limit, offset))


@expert_bp.route("/nodes/<node_id>", methods=["GET"])
def get_node(node_id):
    node = expert_db.get_node(node_id)
    if not node:
        return jsonify({"detail": "Node not found"}), 404
    node["edges"] = expert_db.get_node_edges(node_id)
    return jsonify(node)


@expert_bp.route("/nodes", methods=["POST"])
def create_node():
    data = request.get_json()
    if not data or not data.get("type") or not data.get("label"):
        return jsonify({"detail": "Missing type or label"}), 400
    node = expert_db.create_node(data["type"], data["label"], data.get("properties"))
    return jsonify(node), 201


@expert_bp.route("/nodes/<node_id>", methods=["PUT"])
def update_node(node_id):
    data = request.get_json()
    if not data:
        return jsonify({"detail": "No data"}), 400
    node = expert_db.update_node(node_id, data.get("label"), data.get("properties"))
    if not node:
        return jsonify({"detail": "Node not found"}), 404
    return jsonify(node)


@expert_bp.route("/nodes/<node_id>", methods=["DELETE"])
def delete_node(node_id):
    if expert_db.delete_node(node_id):
        return jsonify({"ok": True})
    return jsonify({"detail": "Node not found"}), 404


# ── Edge CRUD ──────────────────────────────────────────────────────────

@expert_bp.route("/edges", methods=["POST"])
def create_edge():
    data = request.get_json()
    if not data or not data.get("source_id") or not data.get("target_id") or not data.get("type"):
        return jsonify({"detail": "Missing source_id, target_id, or type"}), 400
    edge = expert_db.create_edge(
        data["source_id"], data["target_id"], data["type"],
        data.get("properties"), data.get("weight", 1.0),
    )
    return jsonify(edge), 201


@expert_bp.route("/edges/<edge_id>", methods=["DELETE"])
def delete_edge(edge_id):
    if expert_db.delete_edge(edge_id):
        return jsonify({"ok": True})
    return jsonify({"detail": "Edge not found"}), 404


# ── Search ─────────────────────────────────────────────────────────────

@expert_bp.route("/search", methods=["GET"])
def search():
    query = request.args.get("q", "")
    node_type = request.args.get("type")
    if not query:
        return jsonify({"detail": "Missing query parameter 'q'"}), 400
    results = expert_db.search_nodes(query, node_type)
    return jsonify(results)


# ── AI: Extract (SSE) ──────────────────────────────────────────────────

@expert_bp.route("/ai/extract", methods=["POST"])
def ai_extract():
    if "file" not in request.files:
        return jsonify({"detail": "No file part"}), 400
    file = request.files["file"]
    if file.filename == "":
        return jsonify({"detail": "No selected file"}), 400

    file_content = file.read().decode("utf-8", errors="replace")

    async def _gen():
        async for event in stream_extract_profile(file_content):
            yield event

    return make_sse_response(_gen)


# ── AI: Chat (SSE) ─────────────────────────────────────────────────────

@expert_bp.route("/ai/chat", methods=["POST"])
def ai_chat():
    data = request.get_json()
    if not data or not data.get("message"):
        return jsonify({"detail": "Missing message"}), 400

    message = data["message"]
    action = data.get("action", "chat")  # chat | search | match | analyze

    async def _gen():
        async for event in stream_expert_chat(message, action):
            yield event

    return make_sse_response(_gen)


@expert_bp.route("/ai/agent", methods=["POST"])
def ai_agent():
    """Agent-powered chat with tool calling capability."""
    data = request.get_json()
    if not data or not data.get("message"):
        return jsonify({"detail": "Missing message"}), 400

    message = data["message"]
    history = data.get("history", [])  # optional conversation history

    from app.services.agent_engine import AgentEngine, AGENT_SYSTEM

    messages = [{"role": "system", "content": AGENT_SYSTEM}] + history + [{"role": "user", "content": message}]

    async def _gen():
        engine = AgentEngine()
        async for event in engine.run(messages):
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

    return make_sse_response(_gen)


# ── Graph Analytics ─────────────────────────────────────────────────────

@expert_bp.route("/neighbors/<node_id>", methods=["GET"])
def get_neighbors(node_id):
    try:
        depth = int(request.args.get("depth", 1))
    except (ValueError, TypeError):
        return jsonify({"detail": "depth must be an integer"}), 400
    depth = min(depth, 5)
    if not expert_db.get_node(node_id):
        return jsonify({"detail": "Node not found"}), 404
    return jsonify(expert_db.get_neighbors(node_id, depth))


@expert_bp.route("/path", methods=["GET"])
def find_path():
    from_id = request.args.get("from")
    to_id = request.args.get("to")
    if not from_id or not to_id:
        return jsonify({"detail": "Missing 'from' or 'to' parameter"}), 400
    path = expert_db.find_shortest_path(from_id, to_id)
    if not path:
        return jsonify({"path": [], "nodes": []})
    nodes = [expert_db.get_node(nid) for nid in path]
    return jsonify({"path": path, "nodes": nodes})


@expert_bp.route("/skill-experts/<skill_name>", methods=["GET"])
def skill_experts(skill_name):
    return jsonify(expert_db.get_skill_experts(skill_name))


@expert_bp.route("/centrality", methods=["GET"])
def centrality():
    return jsonify(expert_db.get_graph_centrality())


@expert_bp.route("/communities", methods=["GET"])
def communities():
    return jsonify(expert_db.get_communities())


# ── Import ─────────────────────────────────────────────────────────────

@expert_bp.route("/import/xlsx", methods=["POST"])
def import_xlsx():
    if "file" not in request.files:
        return jsonify({"detail": "No file part"}), 400
    file = request.files["file"]
    if not file.filename.endswith((".xlsx", ".xls")):
        return jsonify({"detail": "Only .xlsx/.xls files supported"}), 400

    try:
        import openpyxl
    except ImportError:
        return jsonify({"detail": "openpyxl not installed. Run: pip install openpyxl"}), 500

    try:
        wb = openpyxl.load_workbook(file, read_only=True)
        ws = wb.active

        rows = list(ws.iter_rows(min_row=2, values_only=True))
        if not rows:
            return jsonify({"detail": "Empty spreadsheet"}), 400

        headers = [cell.value for cell in list(ws.iter_rows(min_row=1, max_row=1, values_only=True))[0]]

        imported = 0
        errors = []

        for i, row in enumerate(rows):
            try:
                row_data = dict(zip(headers, row))
                name = str(row_data.get("姓名") or row_data.get("name") or "").strip()
                if not name:
                    continue

                props = {}
                field_map = {
                    "职务": "title", "职称": "title", "职级": "title",
                    "联系电话": "phone", "电话": "phone", "phone": "phone",
                    "邮箱": "email", "email": "email",
                    "技术领域": "techDomain", "专业领域": "techDomain",
                    "技术类型": "techType", "技术方向": "techDirection",
                    "研究方向": "researchFocus",
                    "荣誉": "honors", "头衔": "honors",
                    "代表性成果": "achievements", "成果": "achievements",
                    "单位": "org_name", "组织": "org_name", "机构": "org_name",
                    "学历": "education_level", "学位": "education_level",
                    "毕业院校": "education_institution", "学校": "education_institution",
                    "专业": "education_field",
                    "技能": "skills_raw", "专长": "skills_raw",
                }

                for cn, en in field_map.items():
                    val = row_data.get(cn)
                    if val and str(val).strip():
                        props[en] = str(val).strip()

                # Create person node
                person = expert_db.create_node("person", name, props)

                # Create org edge
                org_name = props.pop("org_name", None)
                if org_name:
                    org = expert_db.create_node("org", org_name)
                    expert_db.create_edge(person["id"], org["id"], "BELONGS_TO")

                # Create education edges
                edu_inst = props.pop("education_institution", None)
                if edu_inst:
                    edu_props = {}
                    if props.get("education_level"):
                        edu_props["degree"] = props.get("education_level")
                    if props.get("education_field"):
                        edu_props["field"] = props.get("education_field")
                    edu = expert_db.create_node("education", edu_inst, edu_props)
                    expert_db.create_edge(person["id"], edu["id"], "EDUCATED_AT")

                # Create skill edges
                skills_raw = props.pop("skills_raw", None)
                if skills_raw:
                    for skill_name in skills_raw.replace("，", ",").replace("、", ",").split(","):
                        skill_name = skill_name.strip()
                        if skill_name:
                            skill = expert_db.create_node("skill", skill_name)
                            expert_db.create_edge(person["id"], skill["id"], "HAS_SKILL")

                imported += 1
            except Exception as e:
                errors.append({"row": i + 2, "error": str(e)})

        return jsonify({"imported": imported, "errors": errors})
    except Exception as e:
        return jsonify({"detail": str(e)}), 500
    finally:
        try:
            wb.close()
        except NameError:
            pass
