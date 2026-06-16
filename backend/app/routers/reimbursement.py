"""
智能报销路由 —— Flask Blueprint（/api/reimbursement）。

合并改写自 AiAssistWork 的 routes/{profile,templates,materials,reimbursement,history}.py
（FastAPI → Flask）：Depends(get_db)→直接调 db.*；UploadFile→request.files；
FileResponse→send_file；ApiResponse→ok/fail。
"""

from flask import Blueprint, request, send_file

from app.helpers import ok, fail
from app.modules.reimbursement import db
from app.modules.reimbursement.services.file_service import (
    save_upload,
    get_file_path,
    ensure_output_dir,
)
from app.modules.reimbursement.services.ocr_service import (
    extract_text,
    classify_material,
    generate_summary,
)
from app.modules.reimbursement.services.llm_extract_service import (
    extract_fields as llm_extract_fields,
)
from app.modules.reimbursement.services.field_service import (
    merge_fields,
    get_missing_fields,
    detect_conflict_fields,
    get_low_confidence_fields,
)
from app.modules.reimbursement.services.template_analyzer import analyze_template
from app.modules.reimbursement.services.document_service import (
    fill_word_template,
    generate_package,
    build_fields_dict,
    build_label_fields,
)

reimbursement_bp = Blueprint("reimbursement", __name__, url_prefix="/api/reimbursement")


# ── 健康检查 ──────────────────────────────────────────

@reimbursement_bp.route("/health")
def health():
    return ok({"module": "reimbursement", "status": "ok"})


# ── 用户档案 ──────────────────────────────────────────

@reimbursement_bp.route("/profile/<int:user_id>", methods=["GET"])
def get_profile(user_id):
    profile = db.get_user_profile(user_id)
    if not profile:
        return fail("用户不存在")
    return ok(profile)


@reimbursement_bp.route("/profile/<int:user_id>", methods=["PUT"])
def update_profile(user_id):
    body = request.get_json(silent=True) or {}
    profile = db.update_user_profile(user_id, body)
    return ok(profile)


# ── 模板 ─────────────────────────────────────────────

@reimbursement_bp.route("/templates", methods=["GET"])
def list_templates():
    scenario_type = request.args.get("scenario_type")
    include_inactive = request.args.get("include_inactive", "false").lower() == "true"
    return ok(db.list_templates(scenario_type=scenario_type, include_inactive=include_inactive))


@reimbursement_bp.route("/templates/upload", methods=["POST"])
def upload_template():
    if "file" not in request.files:
        return fail("缺少文件 file")
    file = request.files["file"]
    name = request.form.get("name")
    if not name:
        return fail("缺少模板名称 name")

    save_path, _ = save_upload(file, subdir="templates")
    template = db.create_template({
        "name": name,
        "description": request.form.get("description"),
        "module": request.form.get("module", "reimbursement"),
        "scenario_type": request.form.get("scenario_type"),
        "file_path": save_path,
    })
    return ok(template)


@reimbursement_bp.route("/templates/analyze", methods=["POST"])
def analyze_template_fields():
    """分析上传的 Word 模板，自动识别可填写字段。"""
    if "file" not in request.files:
        return fail("缺少文件 file")
    file = request.files["file"]
    save_path, _ = save_upload(file, subdir="templates")
    detected = analyze_template(save_path)
    return ok(detected)


@reimbursement_bp.route("/templates/<int:template_id>/fields", methods=["GET"])
def get_template_fields(template_id):
    return ok(db.list_template_fields(template_id))


@reimbursement_bp.route("/templates/<int:template_id>/fields", methods=["PUT"])
def update_template_fields(template_id):
    body = request.get_json(silent=True) or {}
    fields = body.get("fields", [])
    return ok(db.replace_template_fields(template_id, fields))


@reimbursement_bp.route("/templates/<int:template_id>/download", methods=["GET"])
def download_template(template_id):
    template = db.get_template(template_id)
    if not template:
        return fail("模板不存在")
    try:
        path = get_file_path(template["file_path"])
    except FileNotFoundError:
        return fail("模板文件不存在")
    return send_file(str(path), as_attachment=True, download_name=f"{template['name']}.docx")


# ── 报销任务 ──────────────────────────────────────────

@reimbursement_bp.route("/tasks", methods=["POST"])
def create_task():
    body = request.get_json(silent=True) or {}
    scenario_type = body.get("scenario_type")
    if not scenario_type:
        return fail("缺少 scenario_type")
    task = db.create_task({
        "user_id": body.get("user_id", 1),
        "template_id": body.get("template_id"),
        "template_ids": body.get("template_ids"),
        "scenario_type": scenario_type,
        "stage": "template_selected",
    })
    return ok(task)


# ── 材料 ─────────────────────────────────────────────

@reimbursement_bp.route("/materials/upload", methods=["POST"])
def upload_materials():
    files = request.files.getlist("files")
    if not files:
        return fail("缺少文件 files")
    task_id = request.form.get("task_id", type=int)
    user_id = request.form.get("user_id", 1, type=int)

    results = []
    for file in files:
        save_path, original = save_upload(file, subdir="uploads")
        ocr_text = extract_text(save_path, original)
        classification = classify_material(ocr_text, original)
        material = db.create_material({
            "task_id": task_id,
            "user_id": user_id,
            "file_name": original,
            "file_path": save_path,
            "material_type": classification["material_type"],
            "ocr_text": ocr_text,
            "confidence": classification["confidence"],
        })
        results.append(material)
    return ok(results)


# ── 预览（OCR + LLM + 字段合并）─────────────────────

@reimbursement_bp.route("/preview", methods=["POST"])
def preview():
    body = request.get_json(silent=True) or {}
    user_id = body.get("user_id", 1)
    task_id = body.get("task_id")
    scenario_type = body.get("scenario_type")
    material_ids = body.get("material_ids", []) or []

    template_ids = body.get("template_ids") or (
        [body["template_id"]] if body.get("template_id") else []
    )
    if not template_ids:
        return fail("未指定模板")

    # 1. 个人档案
    profile = db.get_user_profile(user_id) or {}

    # 2. 多模板字段去重合并
    seen = set()
    template_fields = []
    for tid in template_ids:
        for f in db.list_template_fields(tid):
            if f["field_key"] not in seen:
                seen.add(f["field_key"])
                template_fields.append(f)

    # 3. 材料 OCR 摘要 + LLM 抽取
    materials = db.list_materials_by_ids(material_ids)
    all_extracted = []
    materials_summary = []
    for mat in materials:
        mat_type = mat.get("material_type") or "other"
        ocr_text = mat.get("ocr_text") or ""
        materials_summary.append({
            "material_id": mat["id"],
            "material_type": mat_type,
            "summary": generate_summary(mat_type, ocr_text),
        })
        extracted = llm_extract_fields(
            scenario_type, mat_type, ocr_text, source_material_id=mat["id"]
        )
        all_extracted.extend(extracted)

    # 4. 字段合并 + 缺失/冲突/低置信度检测
    form_fields = merge_fields(profile, all_extracted, template_fields, scenario_type)
    missing = get_missing_fields(form_fields)
    conflict = detect_conflict_fields(all_extracted)
    low_conf = get_low_confidence_fields(form_fields)
    low_conf_set = set(low_conf)
    for f in form_fields:
        if f.field_key in low_conf_set:
            f.status = "low_confidence"

    # 5. 更新任务状态
    if task_id:
        db.update_task_stage(task_id, "field_preview", status="previewed")

    return ok({
        "task_id": task_id,
        "scenario_type": scenario_type,
        "materials_summary": materials_summary,
        "form_fields": [f.to_dict() for f in form_fields],
        "missing_fields": missing,
        "conflict_fields": conflict,
        "low_confidence_fields": low_conf,
    })


# ── 字段确认 ─────────────────────────────────────────

@reimbursement_bp.route("/fields/confirm", methods=["POST"])
def confirm_fields():
    body = request.get_json(silent=True) or {}
    task_id = body.get("task_id")
    form_fields = body.get("form_fields", [])
    if task_id:
        db.save_extracted_fields(task_id, form_fields)
        db.update_task_stage(task_id, "confirmed", status="confirmed")
    return ok({"task_id": task_id, "confirmed": True})


# ── 生成 Word + ZIP ──────────────────────────────────

@reimbursement_bp.route("/generate", methods=["POST"])
def generate_docs():
    body = request.get_json(silent=True) or {}
    task_id = body.get("task_id")
    form_fields = body.get("form_fields", []) or []

    # 必填校验
    missing_labels = [
        f.get("field_label", f.get("field_key"))
        for f in form_fields
        if f.get("required") and not (f.get("value") or "").strip()
    ]
    if missing_labels:
        return fail(f"以下必填字段未填写: {', '.join(missing_labels)}")

    template_ids = body.get("template_ids") or (
        [body["template_id"]] if body.get("template_id") else []
    )
    if not template_ids:
        return fail("未指定模板")

    task = db.get_task(task_id) if task_id else None
    if not task:
        return fail("任务不存在")

    output_dir = ensure_output_dir(task_id)
    fields_dict = build_fields_dict(form_fields)
    label_fields = build_label_fields(form_fields)

    # 对每个模板分别生成填充后的 docx
    docx_records = []
    docx_paths = []
    for tid in template_ids:
        template = db.get_template(tid)
        if not template:
            continue
        docx_name = f"{template['name']}.docx"
        docx_path = str(output_dir / docx_name)
        fill_word_template(template["file_path"], fields_dict, docx_path, label_fields)
        docx_paths.append(docx_path)
        docx_records.append(db.create_generated_file({
            "task_id": task_id,
            "file_name": docx_name,
            "file_path": docx_path,
            "file_type": "docx",
        }))

    # 关联佐证材料
    materials = db.list_materials_by_task(task_id)
    material_paths = [m["file_path"] for m in materials if m.get("file_path")]

    # 生成 ZIP 包（docx + 佐证材料）
    zip_name = f"reimbursement_task_{task_id}.zip"
    zip_path = generate_package(docx_paths, material_paths, str(output_dir), zip_name=zip_name)
    zip_record = db.create_generated_file({
        "task_id": task_id,
        "file_name": zip_name,
        "file_path": zip_path,
        "file_type": "zip",
    })

    db.update_task_stage(task_id, "generated", status="generated")

    return ok({
        "task_id": task_id,
        "files": docx_records,
        "zip_file": zip_record,
    })


# ── 下载 ─────────────────────────────────────────────

@reimbursement_bp.route("/download/<int:file_id>", methods=["GET"])
def download_file(file_id):
    gen_file = db.get_generated_file(file_id)
    if not gen_file:
        return fail("文件不存在")
    try:
        path = get_file_path(gen_file["file_path"])
    except FileNotFoundError:
        return fail("文件不存在")
    return send_file(str(path), as_attachment=True, download_name=gen_file["file_name"])


# ── 历史记录 ─────────────────────────────────────────

@reimbursement_bp.route("/history", methods=["GET"])
def get_history():
    user_id = request.args.get("user_id", 1, type=int)
    limit = request.args.get("limit", 20, type=int)
    offset = request.args.get("offset", 0, type=int)
    return ok(db.list_history(user_id=user_id, limit=limit, offset=offset))
