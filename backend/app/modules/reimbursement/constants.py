"""智能报销模块常量 —— 场景/来源/状态/stage 枚举、路径、mock 开关。"""

import os
from pathlib import Path

# ── 路径（backend/data/reimbursement，运行时文件已被 .gitignore 排除）──
BASE_DIR = Path(__file__).resolve().parents[3]  # backend/
DATA_DIR = BASE_DIR / "data" / "reimbursement"
TEMPLATE_DIR = DATA_DIR / "templates"
UPLOAD_DIR = DATA_DIR / "uploads"
OUTPUT_DIR = DATA_DIR / "outputs"
DB_PATH = Path(os.environ.get("REIMBURSEMENT_DB_PATH", str(DATA_DIR / "reimbursement.db")))

# ── Mock 开关（第一阶段：mock OCR / mock LLM）──
MOCK_OCR = True
MOCK_LLM = True

# ── 默认用户（MVP 不实现登录，固定使用 id=1）──
DEFAULT_USER_ID = 1

# ── 场景类型 ──
SCENARIO_LABELS = {
    "travel": "差旅报销",
    "reception": "接待报销",
    "office_purchase": "办公采购报销",
    "other": "其他报销",
}

# 报销场景 → 报销类别（用于 select 字段智能匹配）
SCENARIO_CATEGORY_MAP = {
    "travel": "差旅费",
    "reception": "业务招待费",
    "office_purchase": "办公费",
}

# ── 字段来源 ──
FIELD_SOURCES = {"profile", "ai", "rule", "manual"}

# ── 字段状态 ──
FIELD_STATUSES = {
    "profile_filled",
    "auto_filled",
    "rule_filled",
    "missing",
    "low_confidence",
    "conflict",
    "modified",
    "confirmed",
}

# ── 任务工作台 stage ──
TASK_STAGES = {
    "intent_confirmed",
    "template_selected",
    "materials_uploaded",
    "recognizing",
    "field_preview",
    "waiting_user_fill",
    "confirmed",
    "generating",
    "generated",
    "error",
}

# ── 材料类型 ──
MATERIAL_TYPES = {
    "invoice": "发票",
    "travel_record": "行程记录",
    "receipt": "水单/消费凭证",
    "invitation": "邀请函",
    "other": "其他",
}

# ── 置信度阈值与默认值（文档 05 §10）──
CONFIDENCE_THRESHOLD = 0.85       # >= 该值 → auto_filled
LOW_CONFIDENCE_THRESHOLD = 0.60   # < 该值 → missing/low_confidence
PROFILE_CONFIDENCE = 1.0
RULE_CONFIDENCE = 0.95
MOCK_AI_CONFIDENCE = 0.85
MANUAL_CONFIDENCE = 1.0
