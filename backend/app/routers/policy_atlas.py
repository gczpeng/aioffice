"""制度全景可视化路由（Flask Blueprint，前缀 /api/policy-atlas）。"""

from flask import Blueprint, request

from app.helpers import make_sse_response, ok, fail
from app.modules.policy_atlas import db, seed, analyzer, constants as C

policy_atlas_bp = Blueprint("policy_atlas", __name__, url_prefix="/api/policy-atlas")


def _ensure_ready():
    db.init_db()


@policy_atlas_bp.route("/health", methods=["GET"])
def health():
    return ok({"status": "ok"})


@policy_atlas_bp.route("/constants", methods=["GET"])
def constants():
    """前端所需的层级/领域/状态/关系类型 常量与配色。"""
    return ok(db.constants_dump())


@policy_atlas_bp.route("/seed", methods=["POST"])
def do_seed():
    """填充/重置国企示例数据。body: {force?: bool}"""
    _ensure_ready()
    force = (request.get_json(silent=True) or {}).get("force", False)
    if not force:
        # 首次自动种子（若无数据）
        result = seed.seed_all(force=False)
        if not result["seeded"]:
            return ok(result)
        return ok(result)
    return ok(seed.seed_all(force=True))


@policy_atlas_bp.route("/overview", methods=["GET"])
def overview():
    _ensure_ready()
    return ok(db.overview())


@policy_atlas_bp.route("/hierarchy", methods=["GET"])
def hierarchy():
    _ensure_ready()
    return ok(db.hierarchy())


@policy_atlas_bp.route("/graph", methods=["GET"])
def graph():
    _ensure_ready()
    rtypes = request.args.get("relation_types")
    relation_types = [t for t in rtypes.split(",") if t] if rtypes else None
    return ok(db.graph_data(relation_types))


@policy_atlas_bp.route("/matrix", methods=["GET"])
def matrix():
    _ensure_ready()
    return ok(db.matrix())


@policy_atlas_bp.route("/lifecycle", methods=["GET"])
def lifecycle():
    _ensure_ready()
    return ok(db.lifecycle())


@policy_atlas_bp.route("/processes", methods=["GET"])
def processes():
    _ensure_ready()
    policy_id = request.args.get("policy_id")
    return ok(db.list_processes(policy_id))


@policy_atlas_bp.route("/policies", methods=["GET"])
def list_policies():
    _ensure_ready()
    return ok(db.list_policies(
        category=request.args.get("category") or None,
        level=request.args.get("level") or None,
        status=request.args.get("status") or None,
        q=request.args.get("q") or None,
    ))


@policy_atlas_bp.route("/policies/<pid>", methods=["GET"])
def get_policy(pid):
    _ensure_ready()
    p = db.get_policy(pid)
    if not p:
        return fail("制度不存在", 404)
    return ok(p)


@policy_atlas_bp.route("/policies", methods=["POST"])
def create_policy():
    _ensure_ready()
    data = request.get_json(silent=True) or {}
    if not data.get("title"):
        return fail("title 必填")
    return ok(db.create_policy(data))


@policy_atlas_bp.route("/policies/<pid>", methods=["PUT"])
def update_policy(pid):
    _ensure_ready()
    data = request.get_json(silent=True) or {}
    p = db.update_policy(pid, data)
    if not p:
        return fail("制度不存在", 404)
    return ok(p)


@policy_atlas_bp.route("/policies/<pid>", methods=["DELETE"])
def delete_policy(pid):
    _ensure_ready()
    if not db.delete_policy(pid):
        return fail("制度不存在", 404)
    return ok({"deleted": pid})


@policy_atlas_bp.route("/analyze", methods=["POST"])
def analyze():
    """AI 健康度分析（SSE）。"""
    _ensure_ready()

    async def _gen():
        async for ev in analyzer.stream_analysis():
            yield ev

    return make_sse_response(_gen, default_event_type="text")


@policy_atlas_bp.route("/analysis/latest", methods=["GET"])
def latest_analysis():
    _ensure_ready()
    return ok(db.latest_analysis("health"))
