# 06. GLM 编码任务拆分

本文件可直接交给 GLM 执行。建议逐阶段完成，不要一次性生成所有代码。

## Phase 0：编码约束

GLM 必须遵守：

1. 不删除 aioffice 原有功能。
2. 不引入 FastAPI。
3. 不把 AiAssistWork 整个复制进来。
4. 不原样迁移 ExpensePage.jsx。
5. 后端报销代码放到 `backend/app/modules/reimbursement` 和 `backend/app/routers/reimbursement.py`。
6. 前端报销代码放到 `frontend/src/components/reimbursement`。
7. 第一阶段使用 mock OCR / mock LLM。
8. 代码必须可运行。

## Phase 1：后端基础

### Task 1.1 创建目录

创建：

```text
backend/app/modules/reimbursement/
backend/app/modules/reimbursement/services/
backend/app/routers/reimbursement.py
backend/app/routers/scenario.py
```

### Task 1.2 实现 db.py

实现：

```python
init_db()
create_user_profile(data)
get_user_profile(user_id)
update_user_profile(user_id, data)
create_template(data)
list_templates(scenario_type=None, include_inactive=False)
get_template(template_id)
replace_template_fields(template_id, fields)
list_template_fields(template_id)
create_task(data)
get_task(task_id)
update_task_stage(task_id, stage, status=None)
create_material(data)
list_materials_by_ids(ids)
list_materials_by_task(task_id)
save_extracted_fields(task_id, fields)
create_generated_file(data)
get_generated_file(file_id)
list_history(user_id=1, limit=20, offset=0)
```

### Task 1.3 注册 Blueprint

修改 `backend/main.py`，注册：

```python
reimbursement_db.init_db()
app.register_blueprint(reimbursement_bp)
app.register_blueprint(scenario_bp)
```

## Phase 2：服务层迁移

### Task 2.1 constants.py

实现字段来源、状态、任务阶段、场景映射。

### Task 2.2 ocr_service.py

迁移 mock OCR：

- MOCK_OCR_TEXTS
- 文件名关键词分类
- extract_text
- classify_material
- generate_summary

### Task 2.3 llm_extract_service.py

迁移 mock LLM 抽取：

- MOCK_EXTRACTED_FIELDS
- extract_fields
- _build_prompt

注意文件名不要叫 `llm_service.py`，避免冲突。

### Task 2.4 field_service.py

实现：

```python
merge_fields(profile, extracted_fields, template_fields, scenario_type=None)
get_missing_fields(fields)
detect_conflict_fields(extracted_fields)
get_low_confidence_fields(fields)
```

### Task 2.5 template_analyzer.py

支持：

```text
{{field_key}}
【P】
【A】
【M】
【P:描述】
【A:描述】
【M:描述】
□ / ☑
```

### Task 2.6 document_service.py

实现：

```python
build_fields_dict(form_fields)
build_label_fields(form_fields)
fill_word_template(template_path, fields, output_path, label_fields=None)
generate_package(docx_paths, material_paths, output_dir)
ensure_output_dir(task_id)
```

## Phase 3：后端接口

### Task 3.1 scenario.py

实现：

```text
POST /api/scenario/detect
```

第一阶段关键词识别即可。

### Task 3.2 reimbursement.py

实现：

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

所有接口返回：

```python
{"code": 0, "message": "success", "data": data}
```

## Phase 4：前端类型和 API

### Task 4.1 创建 types/reimbursement.ts

定义：

- ReimbursementScenarioType
- ReimbursementStage
- FieldSource
- FieldStatus
- Template
- Material
- FormField
- PreviewResponse
- GenerateResponse

### Task 4.2 创建 api/reimbursementApi.ts

实现：

```ts
detectScenario
getTemplates
createReimbursementTask
uploadMaterials
previewReimbursement
confirmFields
generateReimbursement
getDownloadUrl
```

## Phase 5：前端工作台组件

### Task 5.1 FieldStatusTag.tsx

显示字段状态标签。

### Task 5.2 TemplateMatchPanel.tsx

加载模板，支持多选，默认全选。

### Task 5.3 MaterialUploadPanel.tsx

多文件上传，展示材料识别结果。

### Task 5.4 FieldReviewPanel.tsx

字段预览、编辑、补充、确认。

### Task 5.5 GenerateResultPanel.tsx

展示生成文件，支持下载。

### Task 5.6 ReimbursementWorkspace.tsx

主控报销流程。

状态：

```ts
stage
taskId
scenarioType
templates
selectedTemplateIds
materials
previewData
formFields
generateResult
```

动作：

```ts
handleCreateTask()
handleMaterialsUploaded()
handleStartPreview()
handleConfirmFields()
handleGenerate()
handleReset()
```

## Phase 6：App.tsx 接入

1. 增加 `reimbursement` appMode。
2. 引入 ReimbursementWorkspace。
3. 增加智能报销入口按钮。
4. 第一阶段可按钮进入；第二阶段再接入对话识别。

## Phase 7：测试

### 后端测试

```bash
curl http://localhost:8000/api/reimbursement/health
```

```bash
curl -X POST http://localhost:8000/api/scenario/detect \
  -H "Content-Type: application/json" \
  -d '{"message":"我要报销出差费用"}'
```

### 前端测试

1. 启动后端。
2. 启动前端。
3. 进入智能报销。
4. 选择差旅报销。
5. 上传“发票.pdf”。
6. 开始识别。
7. 查看字段预览。
8. 补充缺失字段。
9. 生成文档。
10. 下载 ZIP。

## Phase 8：后续演进任务

1. 接入真实 OCR。
2. 接入真实 LLM。
3. 增加规则引擎。
4. 模板中心平台化。
5. 历史任务恢复。
6. 用户权限体系。
7. 企业审批流。
