# aioffice 智能报销迁移重构编码说明包

本说明包用于指导 GLM / Codex / Claude Code 等编码模型，将 `AiAssistWork` 的智能报销能力迁移重构到 `aioffice` 项目中，并保持 `aioffice` 当前“对话驱动 + 场景工作台”的产品交互范式。

## 核心目标

不是把 `AiAssistWork` 整个复制到 `aioffice`，而是将其中有价值的“报销业务内核”抽象为 `aioffice` 的一个新场景模块：

```text
aioffice
├── AI Docs 文档审查
├── 智能报销
├── 专家库
├── 模板中心
└── 后续更多办公场景
```

## 文档目录

| 文件 | 用途 |
|---|---|
| `00_overall_architecture.md` | 总体架构与迁移原则 |
| `01_migration_scope.md` | 迁移范围：迁什么、不迁什么 |
| `02_backend_refactor_guide.md` | 后端重构说明，适配 aioffice Flask 架构 |
| `03_frontend_refactor_guide.md` | 前端重构说明，适配对话驱动工作台 |
| `04_api_contract.md` | 接口契约 |
| `05_data_model_and_state_machine.md` | 数据模型、字段状态、流程状态机 |
| `06_glm_coding_tasks.md` | 可直接交给 GLM 执行的任务拆分 |
| `07_acceptance_checklist.md` | 验收清单 |
| `prompts/glm_master_prompt.md` | 可复制给 GLM 的总控提示词 |

## 编码总原则

1. 保留 `aioffice` 作为统一产品壳。
2. 保留 `aioffice` 已有文档审查和专家库模块。
3. 将 `AiAssistWork` 的报销能力迁移为 `aioffice` 的 `reimbursement` 场景模块。
4. 不迁移 FastAPI 入口，不直接引入 FastAPI。
5. 不原样迁移 `ExpensePage.jsx` 的传统页面。
6. 第一阶段保留 Mock OCR / Mock LLM。
7. 迁移后代码要能启动、能跑通报销主流程。
