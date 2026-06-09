"""
Agent Tools — callable tools registered with the Agent Engine.

Each tool returns structured data for the LLM to reason about.
"""

import json
from app.services import expert_db


# ── Tool Definitions (OpenAI function calling schema) ───────────────────

TOOL_DEFINITIONS = [
    {
        "name": "search_experts",
        "description": "搜索专家库中的专家。支持按姓名、技能、领域、单位等关键词搜索。",
        "parameters": {
            "type": "object",
            "properties": {
                "query": {"type": "string", "description": "搜索关键词"},
                "node_type": {"type": "string", "description": "限制节点类型: person, skill, org, project, education", "enum": ["person", "skill", "org", "project", "education"]},
            },
            "required": ["query"],
        },
    },
    {
        "name": "get_expert_detail",
        "description": "获取某个专家的详细信息，包括属性和所有关联关系（技能、单位、项目等）。",
        "parameters": {
            "type": "object",
            "properties": {
                "expert_id": {"type": "string", "description": "专家节点ID"},
            },
            "required": ["expert_id"],
        },
    },
    {
        "name": "get_expert_relations",
        "description": "获取某专家的关系网络（N跳内的所有关联节点和边）。",
        "parameters": {
            "type": "object",
            "properties": {
                "expert_id": {"type": "string", "description": "专家节点ID"},
                "depth": {"type": "integer", "description": "关系跳数，默认1", "default": 1},
            },
            "required": ["expert_id"],
        },
    },
    {
        "name": "find_path",
        "description": "查找两个专家之间的关系路径，返回中间经过的所有节点。",
        "parameters": {
            "type": "object",
            "properties": {
                "from_id": {"type": "string", "description": "起始专家ID"},
                "to_id": {"type": "string", "description": "目标专家ID"},
            },
            "required": ["from_id", "to_id"],
        },
    },
    {
        "name": "analyze_skills",
        "description": "分析技能分布情况。可以查看某个技能对应的所有专家，或者获取整体技能统计。",
        "parameters": {
            "type": "object",
            "properties": {
                "skill_name": {"type": "string", "description": "技能名称，不填则返回整体统计"},
            },
        },
    },
    {
        "name": "get_graph_stats",
        "description": "获取专家库整体统计数据：各类型节点数量、边数量等。",
        "parameters": {"type": "object", "properties": {}},
    },
    {
        "name": "get_centrality",
        "description": "获取专家的影响力排名（基于度中心性），返回按连接数排序的专家列表。",
        "parameters": {"type": "object", "properties": {}},
    },
    {
        "name": "get_communities",
        "description": "获取专家库中的社区/聚类信息，发现专家群体结构。",
        "parameters": {"type": "object", "properties": {}},
    },
]


# ── Tool Executors ──────────────────────────────────────────────────────

def _execute_search_experts(query: str, node_type: str = None) -> str:
    results = expert_db.search_nodes(query, node_type, limit=20)
    if not results:
        return json.dumps({"found": 0, "results": [], "message": f"未找到与「{query}」相关的结果"}, ensure_ascii=False)
    return json.dumps({"found": len(results), "results": results}, ensure_ascii=False)


def _execute_get_expert_detail(expert_id: str) -> str:
    node = expert_db.get_node(expert_id)
    if not node:
        return json.dumps({"error": f"未找到ID为 {expert_id} 的节点"}, ensure_ascii=False)
    edges = expert_db.get_node_edges(expert_id)
    # Resolve edge targets
    relations = []
    for e in edges:
        other_id = e["target_id"] if e["source_id"] == expert_id else e["source_id"]
        other = expert_db.get_node(other_id)
        if other:
            direction = "→" if e["source_id"] == expert_id else "←"
            relations.append({
                "type": e["type"],
                "direction": direction,
                "node": {"id": other["id"], "type": other["type"], "label": other["label"]},
            })
    return json.dumps({"node": node, "relations": relations}, ensure_ascii=False)


def _execute_get_expert_relations(expert_id: str, depth: int = 1) -> str:
    subgraph = expert_db.get_neighbors(expert_id, min(depth, 3))
    return json.dumps(subgraph, ensure_ascii=False)


def _execute_find_path(from_id: str, to_id: str) -> str:
    path_ids = expert_db.find_shortest_path(from_id, to_id)
    if not path_ids:
        return json.dumps({"found": False, "message": "未找到连接路径"}, ensure_ascii=False)
    nodes = []
    for nid in path_ids:
        n = expert_db.get_node(nid)
        if n:
            nodes.append({"id": n["id"], "type": n["type"], "label": n["label"]})
    return json.dumps({"found": True, "length": len(path_ids), "path": nodes}, ensure_ascii=False)


def _execute_analyze_skills(skill_name: str = None) -> str:
    if skill_name:
        experts = expert_db.get_skill_experts(skill_name)
        if not experts:
            stats = expert_db.get_graph_stats()
            skill_nodes = [n["label"] for n in expert_db.list_nodes("skill", limit=50)]
            return json.dumps({
                "skill": skill_name,
                "found": False,
                "available_skills": skill_nodes,
                "message": f"未找到技能「{skill_name}」的专家",
            }, ensure_ascii=False)
        return json.dumps({"skill": skill_name, "expert_count": len(experts), "experts": experts}, ensure_ascii=False)
    else:
        stats = expert_db.get_graph_stats()
        skill_nodes = expert_db.list_nodes("skill", limit=100)
        skill_data = []
        for s in skill_nodes:
            experts = expert_db.get_skill_experts(s["label"])
            skill_data.append({"skill": s["label"], "expert_count": len(experts)})
        skill_data.sort(key=lambda x: x["expert_count"], reverse=True)
        return json.dumps({"stats": stats, "skills": skill_data}, ensure_ascii=False)


def _execute_get_graph_stats() -> str:
    return json.dumps(expert_db.get_graph_stats(), ensure_ascii=False)


def _execute_get_centrality() -> str:
    centrality = expert_db.get_graph_centrality()
    return json.dumps({"top_experts": centrality[:20]}, ensure_ascii=False)


def _execute_get_communities() -> str:
    communities = expert_db.get_communities()
    result = []
    for i, comm in enumerate(communities):
        nodes = []
        for nid in comm:
            n = expert_db.get_node(nid)
            if n:
                nodes.append({"id": n["id"], "type": n["type"], "label": n["label"]})
        result.append({"community_id": i, "size": len(nodes), "nodes": nodes})
    return json.dumps({"total_communities": len(result), "communities": result}, ensure_ascii=False)


# ── Dispatch ────────────────────────────────────────────────────────────

_TOOL_EXECUTORS = {
    "search_experts": lambda args: _execute_search_experts(**args),
    "get_expert_detail": lambda args: _execute_get_expert_detail(**args),
    "get_expert_relations": lambda args: _execute_get_expert_relations(**args),
    "find_path": lambda args: _execute_find_path(**args),
    "analyze_skills": lambda args: _execute_analyze_skills(**args),
    "get_graph_stats": lambda args: _execute_get_graph_stats(**args),
    "get_centrality": lambda args: _execute_get_centrality(**args),
    "get_communities": lambda args: _execute_get_communities(**args),
}


def execute_tool(name: str, arguments: dict) -> str:
    """Execute a tool by name with given arguments. Returns JSON string."""
    executor = _TOOL_EXECUTORS.get(name)
    if not executor:
        return json.dumps({"error": f"Unknown tool: {name}"}, ensure_ascii=False)
    try:
        return executor(arguments)
    except Exception as e:
        return json.dumps({"error": f"Tool execution failed: {str(e)}"}, ensure_ascii=False)
