"""
模板字段自动识别服务 — 支持两种标记格式。

迁移自 AiAssistWork template_analyzer.py（原样搬，仅 import re/docx，无 AiAssistWork 依赖）。
DESC_RULES 是业务知识资产，务必完整保留。

标记规则：
  简写格式（单独占位）：【P】、【A】、【M】
    - 系统根据相邻标签文字自动推断字段含义
    - P = 个人档案，A = AI识别，M = 手动填写

  完整格式（混合内容或需精确指定）：【P:描述】、【A:描述】、【M:描述】
    - 中文描述直接表达含义，如 【A:出发日期】
    - 系统根据描述文字映射到内部字段
"""

import re
from docx import Document


# ── 来源类型常量 ──────────────────────────────────────
SOURCE_PROFILE = "profile"
SOURCE_AI = "ai"
SOURCE_MANUAL = "manual"

# 标记字母 → 来源类型
MARKER_TYPE_MAP = {
    "P": SOURCE_PROFILE,
    "A": SOURCE_AI,
    "M": SOURCE_MANUAL,
}


# ── 中文描述 → 字段推断规则 ──────────────────────────────
# key: 中文描述关键词  value: (field_key, field_type, required)
# field_type: text / date / number / textarea
DESC_RULES = {
    # 个人档案字段
    "申请人": ("applicant_name", "text", True),
    "姓名": ("applicant_name", "text", True),
    "填单人": ("filler_name", "text", True),
    "报销人": ("reimburser_name", "text", True),
    "经办人": ("applicant_name", "text", False),
    "部门": ("department", "text", True),
    "处室": ("department", "text", False),
    "报销部门": ("department", "text", True),
    "单位": ("department", "text", False),
    "工号": ("employee_no", "text", False),
    "员工编号": ("employee_no", "text", False),
    "联系电话": ("phone", "text", False),
    "手机": ("phone", "text", False),
    "电话": ("phone", "text", False),
    "邮箱": ("email", "text", False),
    "开户银行": ("bank_name", "text", True),
    "开户行": ("bank_name", "text", True),
    "银行": ("bank_name", "text", False),
    "银行卡号": ("bank_account", "text", True),
    "银行账号": ("bank_account", "text", True),
    "账号": ("bank_account", "text", False),
    "账户名": ("account_name", "text", False),
    "收款方名称": ("account_name", "text", False),
    "收款人": ("account_name", "text", False),
    "审批人": ("approver", "text", False),
    "成本中心": ("cost_center", "text", False),

    # 日期类
    "出发日期": ("travel_start_date", "date", True),
    "开始日期": ("travel_start_date", "date", True),
    "出差开始": ("travel_start_date", "date", True),
    "出差日期": ("travel_start_date", "date", True),
    "填单日期": ("date", "date", False),
    "返回日期": ("travel_end_date", "date", True),
    "结束日期": ("travel_end_date", "date", True),
    "出差结束": ("travel_end_date", "date", True),
    "日期": ("date", "date", False),
    "接待日期": ("reception_date", "date", True),
    "消费日期": ("invoice_date", "date", False),
    "开票日期": ("invoice_date", "date", False),
    "采购日期": ("purchase_date", "date", True),
    "申请日期": ("date", "date", False),

    # 行程类
    "出发地": ("departure", "text", True),
    "出发城市": ("departure", "text", True),
    "始发地": ("departure", "text", True),
    "目的地": ("destination", "text", True),
    "到达地": ("destination", "text", True),
    "目的城市": ("destination", "text", True),
    "出发时间": ("travel_start_date", "text", True),
    "出发时刻": ("travel_start_date", "text", True),
    "结束时间": ("travel_end_date", "text", True),
    "结束时刻": ("travel_end_date", "text", True),
    "到达时间": ("travel_end_date", "text", True),

    # 金额类
    "金额": ("total_amount", "number", True),
    "总金额": ("total_amount", "number", True),
    "报销金额": ("total_amount", "number", True),
    "合计": ("total_amount", "number", True),
    "价税合计": ("total_amount", "number", True),
    "交通费": ("travel_fee", "number", False),
    "住宿费": ("hotel_fee", "number", False),
    "住宿": ("hotel_fee", "number", False),
    "餐饮费": ("meal_fee", "number", False),
    "餐费": ("meal_fee", "number", False),
    "其他费用": ("other_fee", "number", False),

    # 发票类
    "发票号": ("invoice_number", "text", False),
    "发票号码": ("invoice_number", "text", False),
    "发票代码": ("invoice_code", "text", False),
    "销售方": ("seller_name", "text", False),
    "供应商": ("supplier_name", "text", False),
    "购买方": ("buyer_name", "text", False),

    # 文本描述类
    "事由": ("expense_reason", "textarea", True),
    "报销事由": ("expense_reason", "textarea", True),
    "出差事由": ("expense_reason", "textarea", True),
    "报销事由及费用明细": ("expense_reason", "textarea", True),
    "费用明细": ("expense_reason", "textarea", False),
    "费用情况": ("expense_reason", "textarea", False),
    "费用预估": ("expense_reason", "textarea", False),
    "接待事由": ("expense_reason", "textarea", True),
    "原因": ("expense_reason", "textarea", False),
    "说明": ("remark", "textarea", False),
    "备注": ("remark", "textarea", False),
    "附件": ("attachment_list", "textarea", False),
    "附件清单": ("attachment_list", "textarea", False),
    "附件张数": ("attachment_count", "number", False),
    "采购物品": ("purchase_items", "textarea", False),
    "采购内容": ("purchase_items", "textarea", False),
    "接待对象": ("guest_name", "text", True),
    "来客单位": ("guest_company", "text", False),
    "来宾": ("guest_name", "text", False),
    "人数": ("guest_count", "number", False),
    "接待人数": ("guest_count", "number", False),
    "出差天数": ("travel_days", "number", False),
    "天数": ("travel_days", "number", False),
    "项目": ("project_name", "text", False),
    "项目编号": ("project_no", "text", False),
    "任务编号": ("task_no", "text", False),

    # 选择类（复选框组标签）
    "报销类别": ("expense_category", "select", True),
    "费用类别": ("expense_category", "select", False),
    "费用类型": ("expense_category", "select", False),
}

# 报销场景 → 报销类别智能映射
SCENARIO_CATEGORY_MAP = {
    "travel": "差旅费",
    "reception": "业务招待费",
    "office_purchase": "办公费",
}

# 用于未识别描述的默认值
DEFAULT_FIELD_TYPE = "text"
DEFAULT_REQUIRED = False


def _match_description(desc: str) -> tuple:
    """
    根据中文描述匹配字段规则。
    返回 (field_key, field_type, required)。
    """
    cleaned = desc.strip()
    if not cleaned:
        return None

    # 精确匹配
    if cleaned in DESC_RULES:
        return DESC_RULES[cleaned]

    # 包含匹配（优先长 key）
    for key, value in sorted(DESC_RULES.items(), key=lambda x: -len(x[0])):
        if key in cleaned:
            return value

    return None


def _make_field(field_key: str, field_label: str, source_type: str,
                field_type: str = "text", required: bool = False,
                sort_order: int = 0) -> dict:
    """构建标准字段 dict。"""
    return {
        "field_key": field_key,
        "field_label": field_label,
        "placeholder": f"{{{{{field_key}}}}}",
        "required": required,
        "source_type": source_type,
        "field_type": field_type,
        "sort_order": sort_order,
    }


# ── 核心识别正则 ──────────────────────────────────────
# 匹配 【P】 【A】 【M】 或 【P:描述】 【A:描述】 【M:描述】 以及 【M:】（空描述）
MARKER_RE = re.compile(r'【([PAM])(?::(.*?))?】')

# 匹配单个简写标记占满整格的情况
FULL_MARKER_RE = re.compile(r'^【([PAM])】$')


def _is_blank_or_underscores(text: str) -> bool:
    """判断是否为空白/下划线（即未标记的待填位置）。"""
    if not text:
        return True
    cleaned = text.strip()
    if not cleaned:
        return True
    if re.match(r'^[\s_\-—·.。]+$', cleaned):
        return True
    return False


# 复选框模式：□选项名 或 ☑选项名
CHECKBOX_RE = re.compile(r'[□☑]\s*(\S+)')


def _detect_checkboxes(doc, fields: list, seen_keys: set, add_field_fn):
    """
    检测文档中的复选框组（□选项1  ☑选项2  □选项3 模式），
    为每组创建一个 field_type="select" 的字段，附带 options 列表。
    """
    # 收集所有包含 □/☑ 的文本
    texts_to_scan = []

    for para in doc.paragraphs:
        text = para.text.strip()
        if text and ('□' in text or '☑' in text):
            texts_to_scan.append(text)

    for table in doc.tables:
        for row in table.rows:
            for cell in row.cells:
                text = cell.text.strip()
                if text and ('□' in text or '☑' in text):
                    texts_to_scan.append(text)

    for text in texts_to_scan:
        # 提取所有选项
        options = CHECKBOX_RE.findall(text)
        if len(options) < 2:
            continue  # 单个复选框（如 □其他）不构成选择组

        # 提取组标签：复选框前的 "标签：" 或 "标签" 文本
        first_box_pos = text.find('□') if '□' in text else text.find('☑')
        prefix = text[:first_box_pos].strip()
        # 去除尾部冒号和空格
        group_label = re.sub(r'[：:\s]+$', '', prefix).strip()

        if not group_label or len(group_label) > 20:
            continue

        # 通过 DESC_RULES 查找 field_key
        rule = _match_description(group_label)
        if rule:
            field_key, _, required = rule
        else:
            field_key = f"select_{len(fields)}"

        # 跳过已存在的字段（如 department 可能已被标记识别）
        if field_key in seen_keys:
            # 升级已有字段为 select 类型（合并复选框选项）
            for f in fields:
                if f["field_key"] == field_key:
                    f["field_type"] = "select"
                    f["options"] = options
                    break
            continue

        add_field_fn(
            field_key=field_key,
            field_label=group_label,
            source_type=SOURCE_PROFILE,  # 复选框组通常可从档案/场景推断
            field_type="select",
            required=required if rule else False,
        )
        # 将 options 附加到最后添加的字段
        fields[-1]["options"] = options


def analyze_template(file_path: str) -> list:
    """
    分析 Word 模板，识别所有标记字段。

    识别策略（按优先级）：
    1. 在表格/段落文本中搜索 【P】【A】【M】及【P:描述】格式的标记
    2. 对简写标记，使用相邻标签文字推断字段含义
    3. 对完整标记，使用描述文字映射字段
    4. 对于无标记的空白位置，也尝试识别（向后兼容）

    Returns:
        字段配置列表
    """
    doc = Document(file_path)
    fields = []
    seen_keys = set()
    order = 0

    def _add_field(field_key: str, field_label: str, source_type: str,
                   field_type: str = "text", required: bool = False):
        nonlocal order
        if field_key in seen_keys:
            return
        seen_keys.add(field_key)
        fields.append(_make_field(field_key, field_label, source_type,
                                  field_type, required, order))
        order += 1

    # ── 第一步：扫描所有文本中的标记 ──────────────────────
    def _extract_inline_label(text: str, pos: int) -> str:
        """从标记前方文本中提取行内标签。"""
        prefix = text[:pos]
        matches = re.findall(r'([^\s：:【】\d]{2,20}?)\s*[：:]*\s*$', prefix)
        if matches:
            return re.sub(r'[：:：\s]+$', '', matches[-1]).strip()
        return ""

    def _scan_text(text: str, label_hint: str = ""):
        """扫描文本中的标记，返回是否发现标记。"""
        markers = list(MARKER_RE.finditer(text))
        if not markers:
            return False

        for m in markers:
            marker_type = m.group(1)
            desc = m.group(2)  # None=简写, ""=空描述, "文字"=完整描述
            source_type = MARKER_TYPE_MAP.get(marker_type, SOURCE_MANUAL)

            if desc:
                # 完整格式：【A:出发日期】
                rule = _match_description(desc)
                if rule:
                    field_key, field_type, required = rule
                else:
                    field_key = f"f_{order}"
                    field_type = DEFAULT_FIELD_TYPE
                    required = DEFAULT_REQUIRED
                _add_field(field_key, desc, source_type, field_type, required)
            else:
                # 简写格式 【P】 或空描述格式 【M:】— 用标签推断
                # 优先用行内标签，回退到 label_hint
                label = _extract_inline_label(text, m.start()) or label_hint
                if label:
                    rule = _match_description(label)
                    if rule:
                        field_key, field_type, required = rule
                        _add_field(field_key, label, source_type, field_type, required)
                        continue
                field_key = f"f_{order}"
                _add_field(field_key, label or f"字段{order}", source_type)

        return True

    # ── 分析表格 ──────────────────────────────────────
    # python-docx 中合并单元格会让多个 cell 引用指向同一内容，
    # 需要用 set 去重已处理的单元格
    for table in doc.tables:
        for row in table.rows:
            cells = row.cells
            processed_values = set()

            for i in range(len(cells) - 1):
                label_text = re.sub(r'[：:]\s*$', '', cells[i].text).strip()
                value_text = cells[i + 1].text.strip()

                # 跳过已处理的合并单元格
                val_id = id(cells[i + 1]._tc)
                if val_id in processed_values:
                    continue
                processed_values.add(val_id)

                if not label_text or len(label_text) > 20:
                    continue
                # 跳过标签本身也是合并单元格残留的情况
                if label_text == value_text:
                    continue

                # 先尝试扫描标记
                found = _scan_text(value_text, label_text)
                if found:
                    continue

                # 无标记：检查是否为空白待填（向后兼容）
                if _is_blank_or_underscores(value_text):
                    rule = _match_description(label_text)
                    if rule:
                        field_key, field_type, required = rule
                        _add_field(field_key, label_text, SOURCE_MANUAL, field_type, required)

    # ── 第二步：直接扫描表格单元格中的完整标记 ────────────────
    # 处理混合内容单元格（如"自【A:出发时间】至【A:结束时间】..."），
    # 这类单元格在标签+值对扫描中可能被跳过（标签过长或合并单元格）
    for table in doc.tables:
        scanned_cells = set()
        for row in table.rows:
            for cell in row.cells:
                cid = id(cell._tc)
                if cid in scanned_cells:
                    continue
                scanned_cells.add(cid)
                cell_text = cell.text.strip()
                # 只处理包含完整标记 【X:描述】 或空描述标记 【X:】 的单元格
                full_markers = re.findall(r'【[PAM]:.*?】', cell_text)
                if full_markers:
                    _scan_text(cell_text)

    # ── 分析段落 ──────────────────────────────────────
    # 扫描包含 【X:描述】 或 【X】 标记的段落
    # 对简写标记，用行内的 "标签：" 模式来推断字段含义
    for para in doc.paragraphs:
        text = para.text.strip()
        if not text:
            continue
        # 必须包含标记
        if not MARKER_RE.search(text):
            continue

        # 如果段落包含完整格式 【X:描述】或空描述【X:】，直接扫描
        if re.search(r'【[PAM]:.+?】', text):
            _scan_text(text)
            continue

        # 处理简写标记：按 "标签 【X】" 模式逐个匹配
        # 标签部分允许中文、字母、数字、括号及常用连接词
        label_marker_pairs = re.findall(
            r'([^\s：:【】]{2,20}?)\s*[：:]*\s*【([PAM])】', text
        )
        # 清理标签：去除尾部的空格和标点
        cleaned_pairs = []
        for label, marker_type in label_marker_pairs:
            clean = re.sub(r'[：:：\s]+$', '', label).strip()
            if clean and 2 <= len(clean) <= 20:
                cleaned_pairs.append((clean, marker_type))
        for label, marker_type in cleaned_pairs:
            source_type = MARKER_TYPE_MAP.get(marker_type, SOURCE_MANUAL)
            rule = _match_description(label)
            if rule:
                field_key, field_type, required = rule
                _add_field(field_key, label, source_type, field_type, required)

    # ── 第四步：检测复选框组（□/☑ 模式）─────────────────
    _detect_checkboxes(doc, fields, seen_keys, _add_field)

    return fields
