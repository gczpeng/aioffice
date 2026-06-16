# GLM 总控编码提示词

你是一个资深全栈工程师。现在需要在现有 `aioffice` 项目中，将另一个项目 `AiAssistWork` 的智能报销业务能力迁移重构进来。

## 一、总体目标

请在 `aioffice` 中新增“智能报销”场景模块。

这不是简单复制 `AiAssistWork`，而是：

- 保留 `aioffice` 的对话驱动交互范式。
- 保留 `aioffice` 现有 AI Docs 审查功能。
- 保留 `aioffice` 现有专家库功能。
- 将 `AiAssistWork` 的报销业务内核迁移为 `aioffice` 的一个标准场景模块。
- 第一阶段允许使用 mock OCR 和 mock LLM。
- 代码必须可以运行。

## 二、当前项目约束

### aioffice

- 后端：Flask
- 前端：React + TypeScript + Vite
- 已有模块：
  - AI Docs 文档审查
  - 专家库
  - SSE 流式输出
  - 文档段落定位

### AiAssistWork

可迁移内容：

- 智能报销业务流程
- 个人档案
- 模板管理
- 材料上传
- OCR mock
- LLM 字段抽取 mock
- 字段合并
- Word 模板填充
- ZIP 生成

不要直接迁移：

- FastAPI 入口
- SQLAlchemy async 写法
- Ant Design 页面壳
- ExpensePage.jsx 的传统页面形态

## 三、必须遵守

1. 不要删除或破坏 aioffice 原有功能。
2. 不要引入 FastAPI。
3. 不要把 AiAssistWork 整个复制到 aioffice。
4. 不要把 ExpensePage.jsx 原样迁移。
5. 后端新增代码放在：
   - `backend/app/modules/reimbursement`
   - `backend/app/routers/reimbursement.py`
   - `backend/app/routers/scenario.py`
6. 前端新增代码放在：
   - `frontend/src/components/reimbursement`
   - `frontend/src/api/reimbursementApi.ts`
   - `frontend/src/types/reimbursement.ts`
7. 第一阶段使用 sqlite3。
8. 第一阶段使用 mock OCR / mock LLM。
9. 所有接口统一返回 `{ code, message, data }`。
10. 每个阶段完成后说明修改了哪些文件、如何测试。

## 四、后端要实现

创建：

```text
backend/app/modules/reimbursement/
backend/app/modules/reimbursement/services/
backend/app/routers/reimbursement.py
backend/app/routers/scenario.py
```

实现数据库：

```text
backend/data/reimbursement/reimbursement.db
```

创建表：

- user_profiles
- templates
- template_fields
- reimbursement_tasks
- materials
- extracted_fields
- generated_files
- operation_logs

实现服务：

```text
file_service.py
ocr_service.py
llm_extract_service.py
field_service.py
template_analyzer.py
document_service.py
```

实现接口：

```text
POST /api/scenario/detect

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

## 五、前端要实现

创建：

```text
frontend/src/types/reimbursement.ts
frontend/src/api/reimbursementApi.ts
frontend/src/components/reimbursement/
```

组件：

```text
ReimbursementWorkspace.tsx
TemplateMatchPanel.tsx
MaterialUploadPanel.tsx
FieldReviewPanel.tsx
GenerateResultPanel.tsx
ReimbursementStatusBar.tsx
FieldStatusTag.tsx
```

接入 App.tsx：

- 增加 `reimbursement` 模式。
- 增加智能报销入口。
- 第一阶段允许按钮进入。
- 第二阶段再接入对话识别。

## 六、字段状态

必须支持：

```text
profile_filled
auto_filled
rule_filled
missing
low_confidence
conflict
modified
confirmed
```

## 七、流程状态

必须支持：

```text
intent_confirmed
template_selected
materials_uploaded
recognizing
field_preview
waiting_user_fill
confirmed
generating
generated
error
```

## 八、最终验收

完成后应能：

1. 启动 aioffice 后端。
2. 启动 aioffice 前端。
3. 进入智能报销工作台。
4. 创建报销任务。
5. 上传文件名包含“发票”的材料。
6. mock OCR 自动识别材料。
7. mock LLM 自动抽取字段。
8. 合并个人档案和模板字段。
9. 显示字段预览。
10. 补充缺失字段。
11. 生成 Word 文档和 ZIP。
12. 下载生成文件。
13. 原 AI Docs 和专家库仍可用。

请开始按阶段编码。
