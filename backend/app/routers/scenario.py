"""
场景识别路由 —— POST /api/scenario/detect。

第一阶段使用关键词识别。返回大类场景 + 子场景 + 置信度 + 下一步动作。
"""

from flask import Blueprint, request

from app.helpers import ok, fail

scenario_bp = Blueprint("scenario", __name__, url_prefix="/api/scenario")

# 报销大类关键词
REIMBURSEMENT_KEYWORDS = ["报销", "发票", "差旅", "出差", "费用", "水单", "行程", "接待", "采购"]

# 报销子场景关键词 → sub_scenario
SUB_SCENARIO_KEYWORDS = {
    "travel": ["出差", "差旅", "行程", "高铁", "机票", "住宿", "交通"],
    "reception": ["接待", "招待", "来宾", "商务宴请", "宴请"],
    "office_purchase": ["采购", "办公用品", "耗材", "办公"],
}

# （预留）其他大类场景关键词，后续接入
CONTRACT_KEYWORDS = ["合同", "条款", "违约", "付款", "甲方", "乙方"]
EXPERT_KEYWORDS = ["专家", "人才", "技术领域", "找人"]


@scenario_bp.route("/detect", methods=["POST"])
def detect():
    """识别用户输入所属场景。"""
    body = request.get_json(silent=True) or {}
    message = (body.get("message") or "").strip()
    if not message:
        return fail("message 不能为空")

    # 报销大类
    if any(k in message for k in REIMBURSEMENT_KEYWORDS):
        sub_scenario = "other"
        for sub, keywords in SUB_SCENARIO_KEYWORDS.items():
            if any(k in message for k in keywords):
                sub_scenario = sub
                break
        confidence = 0.9 if sub_scenario != "other" else 0.8
        return ok({
            "scenario": "reimbursement",
            "sub_scenario": sub_scenario,
            "confidence": confidence,
            "next_action": "ask_upload_materials",
        })

    # 专家库大类
    if any(k in message for k in EXPERT_KEYWORDS):
        return ok({
            "scenario": "expert",
            "sub_scenario": None,
            "confidence": 0.85,
            "next_action": "open_expert_workspace",
        })

    # 文档审查 / 合同类
    if any(k in message for k in CONTRACT_KEYWORDS):
        return ok({
            "scenario": "docs",
            "sub_scenario": "contract_review",
            "confidence": 0.85,
            "next_action": "ask_upload_document",
        })

    # 暂未命中已知大类
    return ok({
        "scenario": "unknown",
        "sub_scenario": None,
        "confidence": 0.3,
        "next_action": "ask_clarify",
    })
