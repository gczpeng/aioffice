"""
字段合并服务 —— 合并个人档案字段、AI 抽取字段和模板字段，标记缺失/冲突/低置信度。

迁移自 AiAssistWork field_service.py，并按迁移文档增强：
  - 合并时为每个字段设置 confidence / evidence（文档 05 §10）
  - select 字段智能匹配归为 rule_filled（规则推导）
  - 新增 detect_conflict_fields / get_low_confidence_fields（文档 02 §11）
"""

from app.modules.reimbursement.schemas import FormField
from app.modules.reimbursement.constants import (
    SCENARIO_CATEGORY_MAP,
    PROFILE_CONFIDENCE,
    RULE_CONFIDENCE,
    MOCK_AI_CONFIDENCE,
    CONFIDENCE_THRESHOLD,
)


def merge_fields(
    profile: dict | None,
    extracted_fields: list,
    template_fields: list,
    scenario_type: str | None = None,
) -> list:
    """
    合并三类字段来源，生成预填表单。

    Args:
        profile: 用户个人档案 dict（列名作 key，如 {"name": "张三", ...}）
        extracted_fields: AI 抽取字段列表，含 confidence/evidence
        template_fields: 模板定义字段列表
        scenario_type: 报销场景类型，用于 select 字段智能匹配

    Returns:
        合并后的 FormField 列表，每个字段带 source/status/confidence/evidence。
    """
    profile_map = profile or {}

    # 个人档案字段名映射：field_key → profile 列名
    profile_key_map = {
        "applicant_name": "name",
        "department": "department",
        "employee_no": "employee_no",
        "phone": "phone",
        "email": "email",
        "bank_name": "bank_name",
        "bank_account": "bank_account",
        "account_name": "account_name",
        "approver": "default_approver",
        "cost_center": "default_cost_center",
    }

    # AI 抽取字段索引（保留整个字段 dict 以取 confidence/evidence）
    ai_map = {f["field_key"]: f for f in extracted_fields}

    result = []
    for tf in template_fields:
        field_key = tf["field_key"]
        source_type = tf.get("source_type", "manual")
        field_type = tf.get("field_type", "text")
        value = ""
        source = "manual"
        status = "missing"
        confidence = None
        evidence = None

        if source_type == "profile" and field_key in profile_key_map:
            profile_key = profile_key_map[field_key]
            if profile_key in profile_map and profile_map[profile_key]:
                value = str(profile_map[profile_key])
                source = "profile"
                status = "profile_filled"
                confidence = PROFILE_CONFIDENCE
                evidence = "个人档案"

        # AI 可覆盖 profile（保留 AiAssistWork 现有业务行为）
        if source_type in ("ai", "mixed") and field_key in ai_map:
            ai_f = ai_map[field_key]
            if ai_f.get("value"):
                value = str(ai_f.get("value"))
                source = "ai"
                status = "auto_filled"
                confidence = ai_f.get("confidence", MOCK_AI_CONFIDENCE)
                evidence = ai_f.get("evidence")

        if source_type == "manual":
            # 纯手工字段，保持 missing
            pass

        if source_type == "mixed":
            # 混合字段：优先 profile，其次 ai，最后 manual
            if status == "missing" and field_key in ai_map and ai_map[field_key].get("value"):
                ai_f = ai_map[field_key]
                value = str(ai_f.get("value"))
                source = "ai"
                status = "auto_filled"
                confidence = ai_f.get("confidence", MOCK_AI_CONFIDENCE)
                evidence = ai_f.get("evidence")

        # ── select 字段智能匹配（规则推导）──
        if field_type == "select" and not value:
            options = tf.get("options") or []
            if field_key == "expense_category" and scenario_type:
                matched = SCENARIO_CATEGORY_MAP.get(scenario_type, "")
                if matched and matched in options:
                    value = matched
                    source = "rule"
                    status = "rule_filled"
                    confidence = RULE_CONFIDENCE
                    evidence = f"场景映射：{scenario_type}"

        result.append(FormField(
            field_key=field_key,
            field_label=tf.get("field_label", field_key),
            value=value,
            source=source,
            status=status,
            required=tf.get("required", False),
            field_type=field_type,
            options=tf.get("options"),
            confidence=confidence,
            evidence=evidence,
        ))

    return result


def get_missing_fields(fields: list) -> list:
    """返回缺失的必填字段 key 列表。"""
    return [f.field_key for f in fields if f.required and f.status == "missing" and not f.value]


def detect_conflict_fields(extracted_fields: list) -> list:
    """检测多材料抽取同一字段但值不同的情况，返回冲突 field_key 列表。"""
    from collections import defaultdict

    values = defaultdict(set)
    for f in extracted_fields:
        v = (f.get("value") or "").strip()
        if v:
            values[f.get("field_key")].add(v)
    return [k for k, vs in values.items() if len(vs) > 1]


def get_low_confidence_fields(fields: list) -> list:
    """返回 confidence 低于阈值且有值的字段 key 列表（真实 OCR 接入后生效）。"""
    result = []
    for f in fields:
        c = getattr(f, "confidence", None)
        if c is not None and c < CONFIDENCE_THRESHOLD and f.value:
            result.append(f.field_key)
    return result
