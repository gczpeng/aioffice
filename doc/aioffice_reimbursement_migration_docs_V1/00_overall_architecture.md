# 00. 总体架构设计

## 1. 当前项目判断

### aioffice

`aioffice` 适合作为统一产品壳，原因：

- 已经有对话式入口和会话侧边栏。
- 已经有文档审查工作台。
- 已经支持文档上传、文档解析、流式 AI 输出。
- 已经有专家库 / 图谱模块。
- 前端是 React + TypeScript，更适合作为长期演进基础。
- 后端是 Flask，结构轻量。

### AiAssistWork

`AiAssistWork` 适合作为智能报销业务内核来源，原因：

- 已有个人档案。
- 已有模板管理。
- 已有报销任务。
- 已有材料上传。
- 已有 OCR mock。
- 已有 LLM 字段抽取 mock。
- 已有字段合并服务。
- 已有 Word 模板填充和 ZIP 生成。
- 已有字段来源和状态设计。

## 2. 重构目标

将 `AiAssistWork` 中的报销业务能力迁移到 `aioffice` 中，形成：

```text
aioffice
├── 对话入口
├── AI Docs 文档审查场景
├── 智能报销场景
├── 专家库场景
├── 模板中心
├── 个人档案
└── 历史任务
```

## 3. 产品交互范式

采用：

```text
对话驱动 + 场景工作台 + 结构化预览
```

用户入口示例：

```text
用户：我要报销上周去上海出差的费用，材料我上传一下。
系统：我判断这是差旅报销场景，将帮你匹配模板、识别材料、自动填表并生成报销材料包。
```

系统流程：

```text
用户自然语言
↓
场景识别
↓
创建报销任务
↓
推荐/选择模板
↓
上传材料
↓
OCR/LLM 字段抽取
↓
字段合并与预览
↓
用户补充/确认
↓
生成 Word / ZIP
```

## 4. 目标前端结构

```text
frontend/src/
├── App.tsx
├── components/
│   ├── Sidebar.tsx
│   ├── ReviewWorkspace.tsx
│   └── reimbursement/
│       ├── ReimbursementWorkspace.tsx
│       ├── MaterialUploadPanel.tsx
│       ├── TemplateMatchPanel.tsx
│       ├── FieldReviewPanel.tsx
│       ├── GenerateResultPanel.tsx
│       ├── ReimbursementStatusBar.tsx
│       └── FieldStatusTag.tsx
├── api/
│   ├── reimbursementApi.ts
│   ├── docsApi.ts
│   └── expertApi.ts
├── hooks/
│   ├── useSessions.ts
│   └── useReimbursementSession.ts
└── types/
    └── reimbursement.ts
```

## 5. 目标后端结构

```text
backend/app/
├── main.py
├── routers/
│   ├── reimbursement.py
│   └── scenario.py
├── modules/
│   └── reimbursement/
│       ├── __init__.py
│       ├── constants.py
│       ├── db.py
│       ├── schemas.py
│       └── services/
│           ├── file_service.py
│           ├── ocr_service.py
│           ├── llm_extract_service.py
│           ├── field_service.py
│           ├── template_analyzer.py
│           └── document_service.py
└── services/
    ├── llm_client.py
    ├── document_parser.py
    └── stream_parser.py
```

## 6. 后端技术策略

`aioffice` 是 Flask，`AiAssistWork` 是 FastAPI。迁移时不要直接复制 FastAPI 路由。

应将 `AiAssistWork` 的路由改写为 Flask Blueprint：

```python
from flask import Blueprint

reimbursement_bp = Blueprint(
    "reimbursement",
    __name__,
    url_prefix="/api/reimbursement"
)
```

第一阶段建议使用 `sqlite3`，不要强制引入 SQLAlchemy，以降低迁移复杂度，并保持与 `aioffice` 当前专家库模块风格一致。

## 7. 前端技术策略

`AiAssistWork` 的 `ExpensePage.jsx` 是传统步骤式页面，不要原样迁移。

应该迁移其业务流程，重写为：

```text
ReimbursementWorkspace.tsx
├── TemplateMatchPanel
├── MaterialUploadPanel
├── FieldReviewPanel
└── GenerateResultPanel
```

工作台由场景状态驱动，而不是传统路由页面驱动。

## 8. 后续演进设计

迁移后应支持以下扩展：

```text
modules/
├── reimbursement/
├── contract_review/
├── seal_application/
├── finance_reconciliation/
└── admin_procurement/
```

所有场景都遵循：

```text
场景识别 → 任务状态机 → AI 处理 → 结构化预览 → 用户确认 → 结果输出
```
