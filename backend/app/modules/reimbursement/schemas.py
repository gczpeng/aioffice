"""智能报销模块数据结构。

迁移自 AiAssistWork 的 Pydantic schemas，这里改为轻量 dataclass，
供 field_service / document_service 使用（其余接口直接用 dict 传递）。
"""

from dataclasses import dataclass
from typing import List, Optional


@dataclass
class FormField:
    """合并后的表单字段。"""

    field_key: str
    field_label: str = ""
    value: str = ""
    source: str = "manual"          # profile / ai / rule / manual
    status: str = "missing"         # profile_filled / auto_filled / rule_filled /
                                    # missing / low_confidence / conflict / modified / confirmed
    required: bool = False
    field_type: str = "text"        # text / date / number / select / textarea
    options: Optional[List[str]] = None
    confidence: Optional[float] = None
    evidence: Optional[str] = None

    def to_dict(self) -> dict:
        return {
            "field_key": self.field_key,
            "field_label": self.field_label,
            "value": self.value,
            "source": self.source,
            "status": self.status,
            "required": self.required,
            "field_type": self.field_type,
            "options": self.options,
            "confidence": self.confidence,
            "evidence": self.evidence,
        }


def field_from_dict(d: dict) -> FormField:
    """从 dict 构造 FormField，容忍缺字段。"""
    return FormField(
        field_key=d.get("field_key", ""),
        field_label=d.get("field_label", d.get("field_key", "")),
        value=str(d.get("value", "") or ""),
        source=d.get("source", "manual"),
        status=d.get("status", "missing"),
        required=bool(d.get("required", False)),
        field_type=d.get("field_type", "text"),
        options=d.get("options"),
        confidence=d.get("confidence"),
        evidence=d.get("evidence"),
    )
