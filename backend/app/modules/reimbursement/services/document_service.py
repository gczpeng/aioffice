"""
文档生成服务 — Word 模板填充、ZIP 打包。

迁移自 AiAssistWork document_service.py（整体搬，python-docx 与 Flask 完全兼容）。
仅改 2 处 import 路径；generate_package 增加 zip_name 参数以对齐 API 契约命名。

替换流程：
  1. 先把 【P:描述】【A:描述】【M:描述】完整标记 → 替换为对应值（混合内容场景）
  2. 把 【P:】【A:】【M:】空描述标记 → 替换为空串或根据上下文推断
  3. 把 {{field_key}} 原始占位符 → 替换为对应值（向后兼容）
  4. 把 【P】【A】【M】简写标记 → 根据标签文字查找对应值（段落+表格）
"""

import re
import zipfile
from pathlib import Path

from docx import Document

from app.modules.reimbursement.services.file_service import ensure_output_dir
from app.modules.reimbursement.services.template_analyzer import _match_description, MARKER_TYPE_MAP

PLACEHOLDER_RE = re.compile(r"\{\{(\w+)\}\}")
# 完整标记：【P:描述】（有描述的，描述至少1个字符）
FULL_MARKER_RE = re.compile(r'【([PAM]):(.+?)】')
# 空描述标记：【P:】（冒号后无描述）
EMPTY_DESC_MARKER_RE = re.compile(r'【([PAM]):】')
# 简写标记：【P】（无冒号的）
SIMPLE_MARKER_RE = re.compile(r'【([PAM])】')
# 通用标记：匹配所有 【X】/【X:...】/【X:】
ANY_MARKER_RE = re.compile(r'【([PAM])(?::(.*?))?】')


def fill_word_template(template_path: str, fields: dict, output_path: str,
                        label_fields: dict = None) -> str:
    """
    填充 Word 模板，支持三种占位符格式。

    Args:
        template_path: 模板文件路径
        fields: 字段映射，如 {"applicant_name": "张三", ...}
        output_path: 输出文件路径
        label_fields: 标签到值的映射，如 {"费用情况": "交通费..."}，优先于 DESC_RULES
    """
    if label_fields is None:
        label_fields = {}
    doc = Document(template_path)

    def _resolve_by_label(label: str) -> str:
        """通过标签查找字段值：先查 DESC_RULES → field_key → fields，再查 label_fields。"""
        if label:
            rule = _match_description(label)
            if rule:
                val = fields.get(rule[0], "")
                if val:
                    return val
            val = label_fields.get(label, "")
            if val:
                return val
        return ""

    def _replace_full_markers(text: str) -> str:
        """替换 【A:出发日期】 格式的完整标记。"""
        def _repl(m):
            return _resolve_by_label(m.group(2))
        return FULL_MARKER_RE.sub(_repl, text)

    def _replace_empty_desc_markers(text: str, label_hint: str = "") -> str:
        """替换 【M:】 格式的空描述标记，优先使用行内标签推断。"""
        def _repl(m):
            inline_label = _extract_label_from_prefix(text[:m.start()])
            label = inline_label or label_hint
            return _resolve_by_label(label)
        return EMPTY_DESC_MARKER_RE.sub(_repl, text)

    def _replace_placeholders(text: str) -> str:
        """替换 {{field_key}} 格式的原始占位符。"""
        return PLACEHOLDER_RE.sub(lambda m: str(fields.get(m.group(1), "")), text)

    def _replace_all(text: str, label_hint: str = "") -> str:
        """替换完整标记和占位符（不含空描述标记——需要完整段落上下文）。"""
        text = _replace_full_markers(text)
        text = _replace_placeholders(text)
        return text

    def _replace_all_with_context(text: str, label_hint: str = "") -> str:
        """替换所有标记，包括需要行内上下文的空描述标记。"""
        text = _replace_full_markers(text)
        text = _replace_empty_desc_markers(text, label_hint)
        text = _replace_placeholders(text)
        return text

    # ── 第一步：处理完整标记和 {{}} 占位符（run 级别）────────
    for table in doc.tables:
        for row in table.rows:
            cells = row.cells
            for i in range(len(cells)):
                label_hint = _find_cell_label_hint(cells, i)
                for paragraph in cells[i].paragraphs:
                    _apply_to_paragraph(paragraph, lambda t: _replace_all(t, label_hint))

    for paragraph in doc.paragraphs:
        label_hint = _extract_label_hint(paragraph.text)
        _apply_to_paragraph(paragraph, lambda t: _replace_all(t, label_hint))

    # ── 第一步半：处理空描述标记 【M:】（段落级别，需要完整上下文）──
    for table in doc.tables:
        for row in table.rows:
            cells = row.cells
            for i in range(len(cells)):
                label_hint = _find_cell_label_hint(cells, i)
                for paragraph in cells[i].paragraphs:
                    _apply_to_paragraph_context(paragraph, lambda t: _replace_all_with_context(t, label_hint))

    for paragraph in doc.paragraphs:
        label_hint = _extract_label_hint(paragraph.text)
        _apply_to_paragraph_context(paragraph, lambda t: _replace_all_with_context(t, label_hint))

    # ── 第二步：处理简写标记 【P】【A】【M】────────────────
    _process_simple_markers(doc, fields, label_fields)

    # ── 第三步：处理复选框组（□/☑ 模式）────────────────────
    _process_checkboxes(doc, fields)

    Path(output_path).parent.mkdir(parents=True, exist_ok=True)
    doc.save(output_path)
    return output_path


def _find_cell_label_hint(cells, idx: int) -> str:
    """在表格中向前查找非标记、非空的标签文本。"""
    for j in range(idx - 1, -1, -1):
        lt = cells[j].text.strip()
        if lt and not ANY_MARKER_RE.search(lt):
            return re.sub(r'[：:]\s*$', '', lt).strip()
    return ""


def _apply_to_paragraph_context(paragraph, replace_fn):
    """在段落完整文本级别替换（不逐 run 处理），确保有完整的行内上下文。"""
    full_text = paragraph.text
    if not (EMPTY_DESC_MARKER_RE.search(full_text) or
            ANY_MARKER_RE.search(full_text) or
            PLACEHOLDER_RE.search(full_text)):
        return
    replaced = replace_fn(full_text)
    if replaced != full_text:
        if paragraph.runs:
            paragraph.runs[0].text = replaced
            for run in paragraph.runs[1:]:
                run.text = ""
        else:
            paragraph.text = replaced


def _extract_label_hint(text: str) -> str:
    """从文本中提取标签提示（"标签：" 后面跟着标记的模式）。"""
    # 匹配 "标签 【X】" 或 "标签：【X】" 中的标签部分
    pairs = re.findall(r'([^\s：:【】]{2,20}?)\s*[：:]*\s*【[PAM]', text)
    if pairs:
        # 取最后一个（最靠近标记的）标签
        return re.sub(r'[：:：\s]+$', '', pairs[-1]).strip()
    return ""


# 复选框模式
_CHECKBOX_OPTION_RE = re.compile(r'([□☑])\s*(\S+)')


def _process_checkboxes(doc, fields: dict):
    """
    处理文档中的复选框组（□/☑ 模式）。
    根据字段值自动勾选对应选项，取消其他选项。

    逻辑：
    1. 扫描段落和表格单元格中的 □/☑ 文本
    2. 提取组标签（复选框前的文字）→ 通过 DESC_RULES 查找 field_key
    3. 用 fields[field_key] 的值匹配选项名
    4. 将匹配选项前的 □→☑，将其他选项前的 ☑→□
    """
    def _process_text(text: str) -> str:
        """处理单行文本中的复选框，返回替换后的文本。"""
        # 检查是否包含复选框
        if '□' not in text and '☑' not in text:
            return text

        # 提取所有选项
        options = _CHECKBOX_OPTION_RE.findall(text)
        if len(options) < 2:
            return text  # 单个复选框不处理

        # 提取组标签
        first_box_pos = text.find('□') if '□' in text else text.find('☑')
        prefix = text[:first_box_pos].strip()
        group_label = re.sub(r'[：:\s]+$', '', prefix).strip()

        if not group_label:
            return text

        # 通过 DESC_RULES 查找 field_key → 获取选中值
        rule = _match_description(group_label)
        if not rule:
            return text
        field_key = rule[0]
        selected_value = fields.get(field_key, "")
        if not selected_value:
            return text

        # 确定选中项：精确匹配优先，否则降级为包含匹配
        option_names = [opt[1] for opt in options]
        matched_option = None
        # 第一轮：精确匹配
        for name in option_names:
            if name == selected_value:
                matched_option = name
                break
        # 第二轮：包含匹配（值是选项的子串，或选项是值的子串）
        if matched_option is None and len(selected_value) >= 2:
            for name in option_names:
                if selected_value in name or name in selected_value:
                    matched_option = name
                    break

        if matched_option is None:
            return text  # 无匹配项，保持原样

        # 执行替换：选中项 □→☑，未选中项 ☑→□
        def _toggle(m):
            box_char = m.group(1)
            option_name = m.group(2)
            if option_name == matched_option:
                return '☑' + option_name
            else:
                return '□' + option_name

        return _CHECKBOX_OPTION_RE.sub(_toggle, text)

    # 处理段落
    for para in doc.paragraphs:
        text = para.text
        if '□' not in text and '☑' not in text:
            continue
        new_text = _process_text(text)
        if new_text != text:
            if para.runs:
                para.runs[0].text = new_text
                for run in para.runs[1:]:
                    run.text = ""
            else:
                para.text = new_text

    # 处理表格单元格
    for table in doc.tables:
        for row in table.rows:
            for cell in row.cells:
                for para in cell.paragraphs:
                    text = para.text
                    if '□' not in text and '☑' not in text:
                        continue
                    new_text = _process_text(text)
                    if new_text != text:
                        if para.runs:
                            para.runs[0].text = new_text
                            for run in para.runs[1:]:
                                run.text = ""
                        else:
                            para.text = new_text


def _process_simple_markers(doc, fields: dict, label_fields: dict):
    """
    处理简写标记 【P】【A】【M】。

    策略：
    1. 表格标签+值对：前一格为标签，后一格为简写标记 → 替换
    2. 段落中："标签 【X】" 模式 → 在段落文本中替换
    3. 混合内容中：简写标记嵌入在其他文本中 → 在文本中替换
    """
    def _resolve(label: str) -> str:
        if label:
            rule = _match_description(label)
            if rule:
                val = fields.get(rule[0], "")
                if val:
                    return val
            val = label_fields.get(label, "")
            if val:
                return val
        return ""

    # ── 表格处理 ──
    for table in doc.tables:
        for row in table.rows:
            cells = row.cells
            for i in range(len(cells)):
                cell_text = cells[i].text.strip()

                # 情况1：整格只有简写标记 → 用前格标签推断
                if SIMPLE_MARKER_RE.fullmatch(cell_text):
                    label = _find_prev_label(cells, i)
                    if label:
                        value = _resolve(label)
                        if value:
                            _set_cell_text(cells[i], value)

                # 情况2：混合内容中包含简写标记 → 在文本中替换
                elif SIMPLE_MARKER_RE.search(cell_text) and not FULL_MARKER_RE.search(cell_text):
                    label = _find_prev_label(cells, i)
                    _replace_simple_in_cell(cells[i], label, fields, label_fields)

    # ── 段落处理 ──
    for paragraph in doc.paragraphs:
        _replace_simple_in_paragraph(paragraph, fields, label_fields=label_fields)


def _find_prev_label(cells, idx: int) -> str:
    """在表格中向前查找非标记、非空的标签文本。"""
    for j in range(idx - 1, -1, -1):
        lt = cells[j].text.strip()
        if lt and not ANY_MARKER_RE.search(lt):
            return re.sub(r'[：:]\s*$', '', lt).strip()
    return ""


def _replace_simple_in_cell(cell, label_hint: str, fields: dict, label_fields: dict):
    """在表格单元格的混合内容中替换简写标记。"""
    for paragraph in cell.paragraphs:
        _replace_simple_in_paragraph(paragraph, fields, label_hint, label_fields)


def _replace_simple_in_paragraph(paragraph, fields: dict, global_label: str = "",
                                  label_fields: dict = None):
    """
    在段落文本中替换简写标记。
    优先使用行内 "标签+标记" 对推断，回退到全局标签。
    """
    if label_fields is None:
        label_fields = {}
    full_text = paragraph.text
    if not SIMPLE_MARKER_RE.search(full_text):
        return
    # 已被完整标记处理过的跳过
    if FULL_MARKER_RE.search(full_text):
        return

    def _resolve(label: str) -> str:
        if label:
            rule = _match_description(label)
            if rule:
                val = fields.get(rule[0], "")
                if val:
                    return val
            val = label_fields.get(label, "")
            if val:
                return val
        return ""

    def _repl_simple(m):
        """替换单个简写标记。"""
        label = _extract_label_from_prefix(full_text[:m.start()]) or global_label
        return _resolve(label)

    new_text = SIMPLE_MARKER_RE.sub(_repl_simple, full_text)
    if new_text != full_text:
        if paragraph.runs:
            paragraph.runs[0].text = new_text
            for run in paragraph.runs[1:]:
                run.text = ""
        else:
            paragraph.text = new_text


def _extract_label_from_prefix(prefix: str) -> str:
    """从标记前方的文本中提取最近的标签。"""
    # 匹配 "中文标签：" 或 "中文标签 " 模式（出现在标记前方）
    # 倒序查找，取最后一个匹配（最靠近标记的）
    matches = re.findall(r'([^\s：:【】\d]{2,20}?)\s*[：:]*\s*$', prefix)
    if matches:
        return re.sub(r'[：:：\s]+$', '', matches[-1]).strip()
    return ""


def _clean_label(text: str) -> str:
    """清理标签文本（去冒号、去标记残留）。"""
    cleaned = re.sub(r'[：:]\s*$', '', text.strip()).strip()
    return cleaned


def _set_cell_text(cell, text: str):
    """设置单元格所有段落的文本。"""
    for paragraph in cell.paragraphs:
        if paragraph.runs:
            paragraph.runs[0].text = text
            for run in paragraph.runs[1:]:
                run.text = ""
        else:
            paragraph.text = text


def _apply_to_paragraph(paragraph, replace_fn):
    """替换段落中的占位符，处理跨 run 情况。"""
    for run in paragraph.runs:
        new_text = replace_fn(run.text)
        if new_text != run.text:
            run.text = new_text

    full_text = paragraph.text
    if ANY_MARKER_RE.search(full_text) or PLACEHOLDER_RE.search(full_text):
        replaced = replace_fn(full_text)
        if paragraph.runs:
            paragraph.runs[0].text = replaced
            for run in paragraph.runs[1:]:
                run.text = ""


def generate_package(
    filled_docx_paths,
    material_paths,
    output_dir,
    zip_name="reimbursement_task.zip",
):
    """生成 ZIP 材料包。支持单个或多个 docx 文件。"""
    output_dir = Path(output_dir)
    output_dir.mkdir(parents=True, exist_ok=True)

    zip_path = output_dir / zip_name

    # 兼容单文件字符串输入
    if isinstance(filled_docx_paths, str):
        filled_docx_paths = [filled_docx_paths]

    with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as zf:
        for docx_path in filled_docx_paths:
            docx_file = Path(docx_path)
            if docx_file.exists():
                zf.write(docx_file, docx_file.name)

        materials_dir = "佐证材料"
        for mat_path in material_paths:
            mat_file = Path(mat_path)
            if mat_file.exists():
                zf.write(mat_file, f"{materials_dir}/{mat_file.name}")

    return str(zip_path)


def _format_date_cn(value: str) -> str:
    """将 YYYY-MM-DD 或 YYYY/M/D 格式的日期转为 YYYY年M月D日。"""
    if not value:
        return value
    m = re.match(r'(\d{4})[-/](\d{1,2})[-/](\d{1,2})', str(value))
    if m:
        return f'{m.group(1)}年{int(m.group(2))}月{int(m.group(3))}日'
    return value


def build_fields_dict(form_fields: list) -> dict:
    """将表单字段列表转换为 field_key → value 的字典。日期字段自动转为中文格式。"""
    result = {}
    for f in form_fields:
        if hasattr(f, "field_key"):
            value = f.value or ""
            field_type = getattr(f, "field_type", "text")
            field_key = f.field_key
        elif isinstance(f, dict):
            value = f.get("value", "") or ""
            field_type = f.get("field_type", "text")
            field_key = f.get("field_key", "")
        else:
            continue
        if field_type == "date":
            value = _format_date_cn(value)
        result[field_key] = value
    return result


def build_label_fields(form_fields: list) -> dict:
    """将表单字段列表转换为 field_label → value 的字典，用于标签匹配。日期字段自动转为中文格式。"""
    result = {}
    for f in form_fields:
        if hasattr(f, "field_key"):
            label = f.field_label or ""
            value = f.value or ""
            field_type = getattr(f, "field_type", "text")
        elif isinstance(f, dict):
            label = f.get("field_label", "")
            value = f.get("value", "") or ""
            field_type = f.get("field_type", "text")
        else:
            continue
        if field_type == "date":
            value = _format_date_cn(value)
        if label and value:
            result[label] = value
    return result


def build_marker_to_field_map(form_fields: list) -> dict:
    """构建标记文本 → 字段值的映射（用于 【A:描述】 格式的替换）。"""
    result = {}
    for f in form_fields:
        if hasattr(f, "field_key"):
            field_key = f.field_key
            field_label = f.field_label
            value = f.value or ""
            source_type = f.source_type
        elif isinstance(f, dict):
            field_key = f.get("field_key", "")
            field_label = f.get("field_label", "")
            value = f.get("value", "") or ""
            source_type = f.get("source_type", "")
        else:
            continue

        if not value:
            continue

        result[field_key] = value
        marker_letter = {"profile": "P", "ai": "A", "manual": "M"}.get(source_type, "M")
        result[f"【{marker_letter}:{field_label}】"] = value

    return result
