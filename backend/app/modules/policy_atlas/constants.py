"""制度全景常量：国企制度体系的维度定义。

效力层级 / 治理领域 / 生命周期 / 关系类型，含显示文案与可视化配色。
"""

# ── 效力层级（自上而下，效力递减）──────────────────────────────────────
# charter: 公司章程；basic: 基本管理制度；specific: 具体规章制度；guide: 操作指引/规范
LEVELS = ["charter", "basic", "specific", "guide"]

LEVEL_LABELS = {
    "charter": "公司章程",
    "basic": "基本管理制度",
    "specific": "具体规章制度",
    "guide": "操作指引/规范",
}

LEVEL_ORDER = {lvl: i for i, lvl in enumerate(LEVELS)}

# 层级配色（与主色系协调，由深到浅）
LEVEL_COLORS = {
    "charter": "#1e3a8a",   # 深蓝
    "basic": "#2563eb",     # 主蓝
    "specific": "#3b82f6",  # 中蓝
    "guide": "#60a5fa",     # 浅蓝
}

# ── 治理领域（13 类，国企典型）─────────────────────────────────────────
CATEGORIES = [
    "公司治理",
    "党的建设",
    "人力资源",
    "财务资产",
    "安全生产",
    "合规风控",
    "内控审计",
    "采购管理",
    "投资管理",
    "战略规划",
    "科技创新",
    "信息化",
    "行政办公",
]

# 领域配色（用于图谱/矩阵区分）
CATEGORY_COLORS = {
    "公司治理": "#2563eb",
    "党的建设": "#dc2626",
    "人力资源": "#0891b2",
    "财务资产": "#16a34a",
    "安全生产": "#ea580c",
    "合规风控": "#7c3aed",
    "内控审计": "#9333ea",
    "采购管理": "#0d9488",
    "投资管理": "#ca8a04",
    "战略规划": "#4f46e5",
    "科技创新": "#0284c7",
    "信息化": "#65a30d",
    "行政办公": "#64748b",
}

# ── 生命周期状态 ───────────────────────────────────────────────────────
STATUSES = ["draft", "effective", "revising", "expiring", "abolished"]

STATUS_LABELS = {
    "draft": "草稿",
    "effective": "生效中",
    "revising": "修订中",
    "expiring": "即将到期",
    "abolished": "已废止",
}

STATUS_COLORS = {
    "draft": "#94a3b8",
    "effective": "#16a34a",
    "revising": "#ca8a04",
    "expiring": "#ea580c",
    "abolished": "#dc2626",
}

# ── 制度关系类型 ───────────────────────────────────────────────────────
# parent 上下位 / supersede 替代 / reference 引用 / detail 细化 / conflict 矛盾 / synergy 协同
RELATION_TYPES = ["parent", "supersede", "reference", "detail", "conflict", "synergy"]

RELATION_LABELS = {
    "parent": "上下位",
    "supersede": "替代",
    "reference": "引用",
    "detail": "细化",
    "conflict": "矛盾",
    "synergy": "协同",
}

RELATION_COLORS = {
    "parent": "#94a3b8",
    "supersede": "#3b82f6",
    "reference": "#0d9488",
    "detail": "#60a5fa",
    "conflict": "#dc2626",
    "synergy": "#16a34a",
}
