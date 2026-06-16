"""
文件管理服务 —— 处理文件上传、保存和读取（Flask 版）。

迁移自 AiAssistWork 的 file_service.py（原为 FastAPI async + UploadFile），
改为同步 + werkzeug FileStorage。
"""

import uuid
from pathlib import Path

from app.modules.reimbursement.constants import OUTPUT_DIR, TEMPLATE_DIR, UPLOAD_DIR


def save_upload(file, subdir: str = "uploads") -> tuple:
    """
    保存上传文件到指定子目录。

    Args:
        file: werkzeug FileStorage（来自 request.files）
        subdir: 子目录名称（uploads / templates）

    Returns:
        (保存路径, 原始文件名)
    """
    base = UPLOAD_DIR if subdir == "uploads" else TEMPLATE_DIR
    base.mkdir(parents=True, exist_ok=True)

    original = file.filename or "upload"
    ext = Path(original).suffix
    unique_name = f"{uuid.uuid4().hex}{ext}"
    save_path = base / unique_name

    file.save(str(save_path))
    return str(save_path), original


def get_file_path(file_path: str) -> Path:
    """验证文件存在并返回 Path 对象。"""
    p = Path(file_path)
    if not p.exists():
        raise FileNotFoundError(f"文件不存在: {file_path}")
    return p


def ensure_output_dir(task_id: int) -> Path:
    """为任务创建输出目录。"""
    task_dir = OUTPUT_DIR / str(task_id)
    task_dir.mkdir(parents=True, exist_ok=True)
    return task_dir
