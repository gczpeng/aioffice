"""
OCR 识别服务 —— MVP 阶段使用 mock 数据。
后续替换为 PaddleOCR 或 Tesseract 实现。

迁移自 AiAssistWork ocr_service.py，仅改 mock 开关来源为模块常量。
"""

from app.modules.reimbursement.constants import MOCK_OCR

# Mock OCR 文本 — 模拟不同类型材料的识别结果
MOCK_OCR_TEXTS = {
    "invoice": """
    增值税电子普通发票
    发票代码：044002100311
    发票号码：23877056
    开票日期：2025年03月15日
    购买方：某某科技有限公司
    销售方：北京某某酒店管理有限公司
    商品名称：住宿服务
    金额：￥680.00
    税额：￥40.80
    价税合计：￥720.80
    备注：住宿1晚
    """,
    "travel_record": """
    中国铁路12306
    订单号：E123456789
    乘车日期：2025年03月14日
    出发站：北京南
    到达站：上海虹桥
    车次：G101
    席别：二等座
    票价：￥553.00
    乘客：张三
    证件号：***1234
    """,
    "receipt": """
    餐饮消费水单
    商户名称：上海某某餐厅
    消费日期：2025-03-14
    消费金额：￥356.00
    支付方式：微信支付
    订单号：WX20250314001234
    """,
    "invitation": """
    邀请函
    致：某某科技有限公司
    我司定于2025年3月15日至3月16日在上海举办技术交流会议。
    诚邀贵公司张三先生参加本次会议。
    会议地点：上海某某会议中心
    联系人：王五
    联系电话：13900139000
    发出单位：上海某某科技有限公司
    """,
    "other": """
    通用材料文本
    日期：2025-03-14
    金额：￥100.00
    说明：办公耗材采购
    """,
}

# Mock 文件名关键词 → 材料类型映射
_FILENAME_KEYWORDS = {
    "发票": "invoice",
    "invoice": "invoice",
    "行程": "travel_record",
    "车票": "travel_record",
    "机票": "travel_record",
    "水单": "receipt",
    "餐饮": "receipt",
    "邀请": "invitation",
    "邀请函": "invitation",
}


def extract_text(file_path: str, file_name: str = "") -> str:
    """
    从文件中提取 OCR 文本。

    Args:
        file_path: 文件保存路径
        file_name: 原始文件名（用于 mock 匹配）

    Returns:
        提取的文本内容
    """
    if MOCK_OCR:
        return _mock_extract_text(file_name)

    # TODO: 接入真实 OCR 服务（PaddleOCR / Tesseract）
    return _mock_extract_text(file_name)


def classify_material(ocr_text: str, file_name: str = "") -> dict:
    """
    识别材料类型。

    Returns:
        {"material_type": str, "confidence": float}
    """
    # 根据文件名关键词初步判断
    for keyword, mat_type in _FILENAME_KEYWORDS.items():
        if keyword in (file_name or "").lower():
            return {"material_type": mat_type, "confidence": 0.9}

    # 根据文本内容判断
    text_lower = (ocr_text or "").lower()
    if "发票" in text_lower or "增值税" in text_lower:
        return {"material_type": "invoice", "confidence": 0.85}
    if "车票" in text_lower or "高铁" in text_lower or "12306" in text_lower or "车次" in text_lower:
        return {"material_type": "travel_record", "confidence": 0.85}
    if "水单" in text_lower or "餐饮" in text_lower or "消费" in text_lower:
        return {"material_type": "receipt", "confidence": 0.8}
    if "邀请" in text_lower or "邀请函" in text_lower:
        return {"material_type": "invitation", "confidence": 0.85}

    return {"material_type": "other", "confidence": 0.5}


def generate_summary(material_type: str, ocr_text: str) -> str:
    """生成材料摘要（用于前端展示）。"""
    import re

    summaries = {
        "invoice": "发票材料",
        "travel_record": "行程记录",
        "receipt": "消费水单",
        "invitation": "邀请函",
        "other": "其他材料",
    }

    # 简单提取金额信息
    amount_match = re.search(r"[￥¥]\s*([\d,.]+)", ocr_text or "")
    amount_str = f"，金额 {amount_match.group(1)} 元" if amount_match else ""

    base = summaries.get(material_type, "未知材料")
    return f"{base}{amount_str}"


def _mock_extract_text(file_name: str) -> str:
    """Mock：根据文件名返回预设 OCR 文本。"""
    name_lower = (file_name or "").lower()
    for keyword, mat_type in _FILENAME_KEYWORDS.items():
        if keyword in name_lower:
            return MOCK_OCR_TEXTS.get(mat_type, MOCK_OCR_TEXTS["other"])

    # 默认返回发票文本
    return MOCK_OCR_TEXTS["invoice"]
