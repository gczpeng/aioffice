"""
场景识别路由 —— POST /api/scenario/detect。

基于 ScenarioRegistry 的关键词快路径识别（方案 6.7 第一阶段）。
返回大类场景 + 子场景 + 置信度 + 下一步动作。后续可在此基础上叠加 LLM 兜底分类。
"""

from dataclasses import dataclass, field
from typing import Optional

from flask import Blueprint, request

from app.helpers import ok, fail

scenario_bp = Blueprint("scenario", __name__, url_prefix="/api/scenario")


@dataclass
class ScenarioRule:
    """一条场景识别规则：关键词命中 → 大类场景 + 子场景细分。"""
    scenario: str
    keywords: list
    next_action: str
    hit_confidence: float = 0.85
    sub_scenarios: dict = field(default_factory=dict)
    default_sub: Optional[str] = None
    sub_confidence: float = 0.9


# 场景注册表 —— 新增大类只需在此追加一条规则（方案 6.7 / 4.3 的 ScenarioDefinition 雏形）。
REGISTRY: list = [
    ScenarioRule(
        scenario="reimbursement",
        keywords=["报销", "发票", "差旅", "出差", "费用", "水单", "行程", "接待", "采购"],
        next_action="ask_upload_materials",
        hit_confidence=0.8,
        sub_confidence=0.9,
        default_sub="other",
        sub_scenarios={
            "travel": ["出差", "差旅", "行程", "高铁", "机票", "住宿", "交通"],
            "reception": ["接待", "招待", "来宾", "商务宴请", "宴请"],
            "office_purchase": ["采购", "办公用品", "耗材", "办公"],
        },
    ),
    ScenarioRule(
        scenario="expert",
        keywords=["专家", "人才", "技术领域", "找人"],
        next_action="open_expert_workspace",
        hit_confidence=0.85,
        default_sub=None,
    ),
    ScenarioRule(
        scenario="docs",
        keywords=["合同", "条款", "违约", "付款", "甲方", "乙方"],
        next_action="ask_upload_document",
        hit_confidence=0.85,
        default_sub="contract_review",
    ),
    ScenarioRule(
        scenario="policy",
        keywords=["制度", "规章", "规程", "办法", "条例", "全景"],
        next_action="open_policy_atlas",
        hit_confidence=0.85,
        default_sub=None,
    ),
]


def detect_scenario(message: str) -> dict:
    """纯关键词场景识别。抽出为独立函数，便于单测，不依赖 Flask request。"""
    for rule in REGISTRY:
        if not any(k in message for k in rule.keywords):
            continue
        sub = rule.default_sub
        matched_sub = False
        for sub_key, keywords in rule.sub_scenarios.items():
            if any(k in message for k in keywords):
                sub = sub_key
                matched_sub = True
                break
        confidence = rule.sub_confidence if matched_sub else rule.hit_confidence
        return {
            "scenario": rule.scenario,
            "sub_scenario": sub,
            "confidence": confidence,
            "next_action": rule.next_action,
        }
    return {
        "scenario": "unknown",
        "sub_scenario": None,
        "confidence": 0.3,
        "next_action": "ask_clarify",
    }


@scenario_bp.route("/detect", methods=["POST"])
def detect():
    """识别用户输入所属场景。"""
    body = request.get_json(silent=True) or {}
    message = (body.get("message") or "").strip()
    if not message:
        return fail("message 不能为空")
    return ok(detect_scenario(message))
