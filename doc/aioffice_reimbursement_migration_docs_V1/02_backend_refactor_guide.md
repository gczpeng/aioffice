# 02. 后端迁移重构说明

## 1. 新增目录

在 `aioffice/backend/app` 下创建：

```text
routers/reimbursement.py
routers/scenario.py
modules/reimbursement/
modules/reimbursement/services/
```

完整结构：

```text
backend/app/modules/reimbursement/
├── __init__.py
├── constants.py
├── db.py
├── schemas.py
└── services/
    ├── __init__.py
    ├── file_service.py
    ├── ocr_service.py
    ├── llm_extract_service.py
    ├── field_service.py
    ├── template_analyzer.py
    └── document_service.py
```

## 2. 修改 main.py

在 `backend/main.py` 中增加：

```python
from app.modules.reimbursement import db as reimbursement_db
from app.routers.reimbursement import reimbursement_bp
from app.routers.scenario import scenario_bp

reimbursement_db.init_db()
app.register_blueprint(reimbursement_bp)
app.register_blueprint(scenario_bp)
```

不要删除已有：

```python
app.register_blueprint(expert_bp)
```

## 3. 数据目录

所有报销运行时文件放到：

```text
backend/data/reimbursement/
├── reimbursement.db
├── templates/
├── uploads/
└── outputs/
```

不要混用 `aioffice/uploads`，不要混入专家库数据库。

## 4. db.py 要求

使用 sqlite3，不使用 SQLAlchemy。

示例：

```python
import sqlite3
import json
import time
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parents[3]
DATA_DIR = BASE_DIR / "data" / "reimbursement"
DB_PATH = DATA_DIR / "reimbursement.db"

def _get_conn():
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys=ON")
    return conn
```

## 5. 数据表

### user_profiles

```sql
CREATE TABLE IF NOT EXISTS user_profiles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT,
    department TEXT,
    employee_no TEXT,
    phone TEXT,
    email TEXT,
    bank_name TEXT,
    bank_account TEXT,
    account_name TEXT,
    default_approver TEXT,
    default_cost_center TEXT,
    created_at REAL NOT NULL,
    updated_at REAL NOT NULL
);
```

### templates

```sql
CREATE TABLE IF NOT EXISTS templates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    description TEXT,
    module TEXT DEFAULT 'reimbursement',
    scenario_type TEXT,
    file_path TEXT NOT NULL,
    is_active INTEGER DEFAULT 1,
    created_at REAL NOT NULL
);
```

### template_fields

```sql
CREATE TABLE IF NOT EXISTS template_fields (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    template_id INTEGER NOT NULL,
    field_key TEXT NOT NULL,
    field_label TEXT NOT NULL,
    placeholder TEXT,
    required INTEGER DEFAULT 0,
    source_type TEXT DEFAULT 'manual',
    field_type TEXT DEFAULT 'text',
    options TEXT,
    sort_order INTEGER DEFAULT 0,
    FOREIGN KEY(template_id) REFERENCES templates(id) ON DELETE CASCADE
);
```

### reimbursement_tasks

```sql
CREATE TABLE IF NOT EXISTS reimbursement_tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER DEFAULT 1,
    template_id INTEGER,
    template_ids TEXT,
    scenario_type TEXT NOT NULL,
    status TEXT DEFAULT 'draft',
    stage TEXT DEFAULT 'intent_confirmed',
    created_at REAL NOT NULL,
    updated_at REAL NOT NULL
);
```

### materials

```sql
CREATE TABLE IF NOT EXISTS materials (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    task_id INTEGER,
    user_id INTEGER DEFAULT 1,
    file_name TEXT NOT NULL,
    file_path TEXT NOT NULL,
    material_type TEXT,
    ocr_text TEXT,
    confidence REAL,
    created_at REAL NOT NULL,
    FOREIGN KEY(task_id) REFERENCES reimbursement_tasks(id) ON DELETE SET NULL
);
```

### extracted_fields

```sql
CREATE TABLE IF NOT EXISTS extracted_fields (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    task_id INTEGER NOT NULL,
    field_key TEXT NOT NULL,
    field_value TEXT DEFAULT '',
    source TEXT DEFAULT 'manual',
    status TEXT DEFAULT 'missing',
    confidence REAL,
    evidence TEXT,
    created_at REAL NOT NULL,
    FOREIGN KEY(task_id) REFERENCES reimbursement_tasks(id) ON DELETE CASCADE
);
```

### generated_files

```sql
CREATE TABLE IF NOT EXISTS generated_files (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    task_id INTEGER NOT NULL,
    file_name TEXT NOT NULL,
    file_path TEXT NOT NULL,
    file_type TEXT DEFAULT 'docx',
    created_at REAL NOT NULL,
    FOREIGN KEY(task_id) REFERENCES reimbursement_tasks(id) ON DELETE CASCADE
);
```

### operation_logs

```sql
CREATE TABLE IF NOT EXISTS operation_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    task_id INTEGER,
    action TEXT NOT NULL,
    detail TEXT,
    created_at REAL NOT NULL
);
```

## 6. db.py 必须实现的函数

```python
init_db()

create_user_profile(data)
get_user_profile(user_id)
update_user_profile(user_id, data)

create_template(data)
list_templates(scenario_type=None, include_inactive=False)
get_template(template_id)
delete_template(template_id)
set_template_active(template_id, is_active)

replace_template_fields(template_id, fields)
list_template_fields(template_id)

create_task(data)
get_task(task_id)
update_task_stage(task_id, stage, status=None)

create_material(data)
list_materials_by_ids(ids)
list_materials_by_task(task_id)

save_extracted_fields(task_id, fields)
list_extracted_fields(task_id)

create_generated_file(data)
get_generated_file(file_id)
list_generated_files(task_id)

list_history(user_id=1, limit=20, offset=0)
```

## 7. constants.py

```python
SCENARIO_LABELS = {
    "travel": "差旅报销",
    "reception": "接待报销",
    "office_purchase": "办公采购报销",
    "other": "其他报销",
}

SCENARIO_CATEGORY_MAP = {
    "travel": "差旅费",
    "reception": "业务招待费",
    "office_purchase": "办公费",
}

FIELD_SOURCES = {"profile", "ai", "rule", "manual"}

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
```

## 8. reimbursement.py Blueprint

```python
from flask import Blueprint, request, jsonify, send_file

reimbursement_bp = Blueprint(
    "reimbursement",
    __name__,
    url_prefix="/api/reimbursement"
)

def ok(data=None, message="success"):
    return jsonify({"code": 0, "message": message, "data": data})

def fail(message, code=1):
    return jsonify({"code": code, "message": message, "data": None})
```

## 9. 必须实现的接口

```text
GET  /api/reimbursement/health
GET  /api/reimbursement/profile/<user_id>
PUT  /api/reimbursement/profile/<user_id>
GET  /api/reimbursement/templates
POST /api/reimbursement/templates/upload
GET  /api/reimbursement/templates/<template_id>/fields
PUT  /api/reimbursement/templates/<template_id>/fields
POST /api/reimbursement/templates/analyze
POST /api/reimbursement/tasks
POST /api/reimbursement/materials/upload
POST /api/reimbursement/preview
POST /api/reimbursement/fields/confirm
POST /api/reimbursement/generate
GET  /api/reimbursement/download/<file_id>
GET  /api/reimbursement/history
```

## 10. scenario.py

新增：

```text
POST /api/scenario/detect
```

第一阶段关键词识别即可。

```python
REIMBURSEMENT_KEYWORDS = ["报销", "发票", "差旅", "出差", "费用", "水单", "行程"]
CONTRACT_KEYWORDS = ["合同", "条款", "违约", "付款", "甲方", "乙方"]
EXPERT_KEYWORDS = ["专家", "人才", "技术领域", "找人"]
```

返回：

```json
{
  "scenario": "reimbursement",
  "sub_scenario": "travel",
  "confidence": 0.86,
  "next_action": "ask_upload_materials"
}
```

## 11. 服务迁移

### ocr_service.py

迁移 AiAssistWork 的 mock OCR：

- MOCK_OCR_TEXTS
- _FILENAME_KEYWORDS
- extract_text()
- classify_material()
- generate_summary()

### llm_extract_service.py

从 AiAssistWork 的 llm_service 迁移并改名，避免和 aioffice 现有 llm_service 冲突。

返回字段结构建议：

```python
{
    "field_key": "amount",
    "value": "720.80",
    "confidence": 0.85,
    "evidence": "价税合计：￥720.80",
    "source_material_id": 1
}
```

### field_service.py

实现：

```python
merge_fields(profile, extracted_fields, template_fields, scenario_type=None)
get_missing_fields(fields)
detect_conflict_fields(extracted_fields)
get_low_confidence_fields(fields)
```

### template_analyzer.py

支持：

```text
{{field_key}}
【P】
【A】
【M】
【P:描述】
【A:描述】
【M:描述】
□/☑ 复选框
```

### document_service.py

实现：

```python
build_fields_dict(form_fields)
build_label_fields(form_fields)
fill_word_template(template_path, fields, output_path, label_fields=None)
generate_package(docx_paths, material_paths, output_dir)
ensure_output_dir(task_id)
```

## 12. 后端禁止事项

GLM 不得：

1. 删除或重写 aioffice 原有 main.py 主体。
2. 删除 expert_bp。
3. 删除 /api/upload 和 /api/review。
4. 引入 FastAPI。
5. 把报销表建进 expert.db。
6. 把运行时文件提交进 git。
7. 把 API key 写死。
