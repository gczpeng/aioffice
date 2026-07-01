import os
import json
import uuid
from dotenv import load_dotenv

load_dotenv()

import asyncio
from cachetools import TTLCache
from flask import Flask, request, jsonify, Response, stream_with_context, g
from flask_cors import CORS
from werkzeug.utils import secure_filename
from app.helpers import make_sse_response
from app.services.document_parser import parse_docx
from app.services.llm_service import stream_review_results
from app.services import expert_db
from app.routers.expert import expert_bp
from app.modules.reimbursement import db as reimbursement_db
from app.routers.reimbursement import reimbursement_bp
from app.routers.scenario import scenario_bp
from app.routers.policy_atlas import policy_atlas_bp
from app.routers.tasks import tasks_bp
from app.routers.agent import agent_bp
from app.core import task_store
from app.modules.policy_atlas import db as policy_atlas_db
from app.modules.policy_atlas import seed as policy_atlas_seed

app = Flask(__name__)
expert_db.init_db()
app.register_blueprint(expert_bp)
reimbursement_db.init_db()
app.register_blueprint(reimbursement_bp)
app.register_blueprint(scenario_bp)
app.register_blueprint(policy_atlas_bp)
app.register_blueprint(tasks_bp)
app.register_blueprint(agent_bp)
# 制度全景：初始化表 + 首次自动种子国企示例数据
policy_atlas_db.init_db()
policy_atlas_seed.seed_all(force=False)
# 任务系统：初始化平台级任务表
task_store.init_db()
app.config['MAX_CONTENT_LENGTH'] = 16 * 1024 * 1024  # S2: 16MB upload limit

# S4: CORS — allow configured origins, default to permissive for dev
_allowed = os.getenv("CORS_ORIGINS", "")
if _allowed:
    CORS(app, origins=[o.strip() for o in _allowed.split(",")])
else:
    CORS(app)


@app.before_request
def _attach_request_id():
    """为每个请求生成/透传 request_id，供统一响应信封与日志关联。"""
    rid = request.headers.get("X-Request-ID") or f"req_{uuid.uuid4().hex[:12]}"
    g.request_id = rid


UPLOAD_DIR = os.getenv("UPLOAD_DIR", "uploads")
if not os.path.exists(UPLOAD_DIR):
    os.makedirs(UPLOAD_DIR)

# S7: TTL cache — max 50 docs, evict after 1 hour of inactivity
doc_cache = TTLCache(maxsize=50, ttl=3600)


@app.route("/")
def root():
    return jsonify({"message": "AI Docs Review Tool API is running"})


@app.route("/api/upload", methods=["POST"])
def upload_document():
    if "file" not in request.files:
        return jsonify({"detail": "No file part"}), 400

    file = request.files["file"]
    if file.filename == "":
        return jsonify({"detail": "No selected file"}), 400

    if not file.filename.endswith(".docx"):
        return jsonify({"detail": "Only .docx files are supported"}), 400

    file_id = str(uuid.uuid4())
    # S1: Sanitize filename to prevent path traversal
    safe_name = secure_filename(file.filename) or "upload.docx"
    file_path = os.path.join(UPLOAD_DIR, f"{file_id}_{safe_name}")

    file.save(file_path)

    try:
        parsed_data = parse_docx(file_path)
        doc_cache[file_id] = parsed_data["paragraphs"]

        return jsonify({
            "file_id": file_id,
            "filename": file.filename,
            "paragraphs": parsed_data["paragraphs"],
            "html": parsed_data["html"]
        })
    except Exception as e:
        return jsonify({"detail": str(e)}), 500
    finally:
        # S8: Clean up uploaded file after parsing (content is in memory cache)
        try:
            os.remove(file_path)
        except OSError:
            pass


@app.route("/api/review", methods=["POST"])
def review_document():
    file_id = request.form.get("file_id")
    prompt = request.form.get("prompt")
    standard_file_id = request.form.get("standard_file_id")

    if not file_id or not prompt:
        return jsonify({"detail": "Missing file_id or prompt"}), 400

    if file_id not in doc_cache:
        return jsonify({"detail": "Document not found"}), 404

    doc_content = doc_cache[file_id]
    # F5: standard_content is a list — will be JSON-serialized in llm_service
    standard_content = doc_cache.get(standard_file_id) if standard_file_id else None

    async def _gen():
        async for event in stream_review_results(doc_content, prompt, standard_content):
            yield event

    return make_sse_response(_gen, default_event_type="raw_text")


if __name__ == "__main__":
    # S3: Debug mode controlled by env var, off by default
    debug = os.getenv("FLASK_DEBUG", "false").lower() == "true"
    app.run(host="0.0.0.0", port=8000, debug=debug)
