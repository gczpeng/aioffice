import os
import json
import uuid
from dotenv import load_dotenv

load_dotenv()

import asyncio
from cachetools import TTLCache
from flask import Flask, request, jsonify, Response, stream_with_context
from flask_cors import CORS
from werkzeug.utils import secure_filename
from app.services.document_parser import parse_docx
from app.services.llm_service import stream_review_results
from app.services import expert_db
from app.routers.expert import expert_bp

app = Flask(__name__)
expert_db.init_db()
app.register_blueprint(expert_bp)
app.config['MAX_CONTENT_LENGTH'] = 16 * 1024 * 1024  # S2: 16MB upload limit

# S4: CORS — allow configured origins, default to permissive for dev
_allowed = os.getenv("CORS_ORIGINS", "")
if _allowed:
    CORS(app, origins=[o.strip() for o in _allowed.split(",")])
else:
    CORS(app)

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

    def event_stream():
        loop = asyncio.new_event_loop()
        asyncio.set_event_loop(loop)

        async def run_stream():
            async for event in stream_review_results(doc_content, prompt, standard_content):
                yield event

        gen = run_stream()
        try:
            while True:
                try:
                    event = loop.run_until_complete(gen.__anext__())
                    event_type = event.get("type", "raw_text")
                    event_data = {k: v for k, v in event.items() if k != "type"}
                    yield f"event: {event_type}\ndata: {json.dumps(event_data, ensure_ascii=False)}\n\n"
                except StopAsyncIteration:
                    break
        finally:
            loop.run_until_complete(gen.aclose())
            loop.close()

    return Response(stream_with_context(event_stream()), mimetype="text/event-stream")


if __name__ == "__main__":
    # S3: Debug mode controlled by env var, off by default
    debug = os.getenv("FLASK_DEBUG", "false").lower() == "true"
    app.run(host="0.0.0.0", port=8000, debug=debug)
