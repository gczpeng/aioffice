# 07 · 专题工作台设计

> AIOffice 统一智能办公平台　|　v1.0　|　2026-06-17
> 覆盖：Docx 审查 / 制度审查 / 人才库 / 报销助手 四个专题的详细设计、状态机、与现有资产复用。

## 0. 通用约定

每个专题工作台都是 `<TopicLayout>` 的**左主区**内容，右侧 `<ChatPanel>` 常驻（见 [03 前端设计](./03_frontend_design.md)）。工作台与对话：
- 共享同一 `session`（含专题现场，如报销字段、制度分析结果）。
- 工作台操作可被对话驱动（Agent 工具回写 session），对话引用工作台上下文。

每个专题在后端注册一个 Scenario（关键词/LLM 描述/Prompt/工具/KB 命名空间，见 [02 §4.1](./02_overall_architecture.md)、[04 §6](./04_backend_design.md)）。

---

## 1. Docx 审查（原 AI Docs）

### 1.1 定位与改名
- 改名：`AI Docs` → `Docx 审查`（仅显示文案；枚举 `docs` 保留）。
- 改名点：`Sidebar.tsx:51` 品牌文字、`App.tsx:274` 标题、`App.tsx:364` toggle 文案、`main.py:47` root message。

### 1.2 复用（最大化）
- 整条骨架原样复用：`document_parser.py`（docx→段落ID）+ `llm_service.py`（SSE 审查）+ `ReviewWorkspace.tsx`（双栏 + 卡片定位）。
- 仅做两件事：
  1. 把 SSE 事件映射到统一协议（`thought/item(review_issue)/done`，见 [04 §7](./04_backend_design.md)）。
  2. `ReviewWorkspace` 作为左主区组件挂入 `<TopicLayout>`，右侧 `<ChatPanel>` 用于追问/改指令（"再严格点""只看合规风险"），审查意见通过 `review_issue` 块同时出现在工作台与对话。

### 1.3 工作台（左主区）
- 沿用现有双栏：左原文（段落 ID 锚点 + 问题徽标）| 右审查意见（严重度过滤/排序）。
- **改造**：当前整页占用 → 改为左主区；右侧对话常驻后，审查意见也可在对话以卡片呈现（双向）。
- 复用 `scrollToParagraph`（`ReviewWorkspace.tsx:243`）做 `doc_ref` 渲染块定位。

### 1.4 Prompt
- 保留现有"资深文档审查专家"System Prompt（`llm_service.py:11-33`），输出 `{id,content,severity,suggestion,quote,category}`。
- 预设审查角色（合同/合规/格式）作为快捷指令（现有 `Requirements.md` 已设想）。

---

## 2. 制度审查（新增）

### 2.1 能力
- 上传一份待审制度（草案/现行 docx/pdf）。
- 基于**制度知识库**（`policy_kb`，[05 §4](./05_knowledge_base.md)）：
  - **合理性审查**：条款是否清晰、可执行、有无漏洞。
  - **矛盾/冲突/重复检测**：与现行制度的口径冲突、重复规定、职责交叉。
  - **合规性**：是否符合上位制度/法规（若有上位库）。
  - **交叉比对**：用户选两份/多份制度 → 条款对照表。
- 输出**带引用的审查报告**（`review_issue` + `kb_citation` 渲染块），矛盾矩阵用 `table` 渲染块。

### 2.2 状态机（左主区）
```
upload_pending
   └─ 上传制度文件
parsing                    （FileParser 解析 + 切片）
   └─ 完成
analyzing                  （向量检索相关现行制度 + LLM 逐条审查 + 矛盾检测，流式）
   └─ 流式产出意见/引用/矩阵
report_ready               （审查报告 + 矛盾矩阵，可追问/导出）
   └─ 用户追问 / 选交叉比对 / 导出
```
- 流式进度真实化（替代报销的假动画思路）：`analyzing` 阶段后端 SSE 推 `thought`/`tool_call(search_policies)`/`item(review_issue)`/`kb_citation`。

### 2.3 工具（scenario='regulation'）
- `search_policies(query, filters)`：向量检索 `policy_kb`，返回 top-K 片段。
- `compare_policies(doc_a, doc_b)`：交叉比对，出对照表。
- `detect_contradictions(doc)`：矛盾/冲突/重复检测，出矛盾矩阵（[05 §4.3](./05_knowledge_base.md)）。

### 2.4 复用与新增
- **复用**：文档解析（FileParser docx/pdf）、SSE 审查流、`review_issue`/`table`/`kb_citation` 渲染器、段落 ID 引用。
- **新增**：`modules/regulation/`（`rag.py` 检索增强、`contradiction.py` 矛盾检测）、`routers/regulation.py`、制度库入库工具、前端 `components/regulation/` 工作台（上传 + 分析进度 + 报告 + 矛盾矩阵 + 交叉比对选择器）。

---

## 3. 人才库（专家库升级）

### 3.1 能力（保留 + 升级）
- 保留：图谱可视化（`react-force-graph-2d`）、表视图、节点 CRUD、关系网络、最短路径、中心性、社区检测、xlsx 导入、AI 简历提取。
- **升级**：从"全量灌库 LLM"→ **混合检索**（图谱结构 + 向量语义，[05 §5](./05_knowledge_base.md)），支持大规模人才库。

### 3.2 工作台（左主区）
- 复用 `ExpertDBWorkspace.tsx` 的图/表/详情/统计/可拖拽分栏（`ExpertDBWorkspace.tsx:25-141`）。
- **改造**：其私有右栏 `ExpertAIPanel` → 统一 `<ChatPanel>`（合并两套对话）；四 action（对话/检索/匹配/分析）改为对话中自然语言 + Agent 工具。
- AI 高亮（`highlightedNodeIds`）保留——Agent 检索结果可高亮图谱节点。

### 3.3 工具（scenario='talent'）
- 现有 8 个图谱工具迁入注册表（`scenario='talent'`）。
- 新增 `semantic_search_experts`（向量检索 `talent_kb`）。
- `serialize_persons_brief` 改为"向量 top-K 后序列化"，解决扩展性。

### 3.4 知识库
- `talent_kb`：每人 profile 向量化；增删改触发增量索引（[05 §5.3](./05_knowledge_base.md)）。
- 图谱（结构）与向量（语义）通过 `node_id` 关联。

---

## 4. 报销助手（补全真实能力）

### 4.1 能力（升级）
- 上传发票/行程单/水单/邀请函（**图片/PDF/Excel**）→ **真实 PaddleOCR**（[06](./06_ocr_excel_doc_parsing.md)）识别 + 版面/表格/发票结构化。
- **真实 LLM** 字段抽取（替代 `llm_extract_service` mock）。
- 字段合并（profile + ai + template + rule）/ 缺失 / 冲突 / 低置信度检测（现有 `field_service.py` 成熟，复用）。
- 人审确认 → 按模板生成 **Word 报销单 + Excel 明细**（新增 xlsx）→ ZIP 下载。

### 4.2 状态机（复用现有，[探索结论]）
现有 `ReimbursementStage`（`types/reimbursement.ts:12-22`）已成熟，**保留**：
```
intent_confirmed → template_selected → recognizing → field_preview → confirmed → generated
```
改造点：
- `recognizing` 阶段：现有 `RecognitionProgressPanel` 是**前端假动画**（4 步 setTimeout）。改为**真实流式**：后端 OCR/抽取推 SSE 进度（`tool_call`/`tool_result`/进度 `item`），前端按真实事件点亮步骤。
- `generate`：输出加 Excel 明细（[06 §5.3](./06_ocr_excel_doc_parsing.md)）。

### 4.3 工作台（左主区）
- 复用现有 Panel 组件树（`ReimbursementAiProgress` + 各 Panel）。
- **改造**：从"嵌入 AssistantHome children 纵向堆叠"→ 挂入 `<TopicLayout>` 左主区；右侧对话常驻。
- `embedded` prop 语义从"嵌入对话流"→"左主区占位"。
- 字段审阅（`FieldReviewPanel`）与对话联动：对话指令改字段 → 工具回写 session → 工作台刷新。

### 4.4 模板（复用，强资产）
- `template_analyzer.py`（~80 条中文描述规则 + 复选框识别）、`document_service.fill_word_template`（3 标记 + 日期中文化）**原样保留**。
- 模板管理：`/api/reimbursement/templates/*` 保留；新增 Excel 模板/输出（二期可做模板中心）。

### 4.5 工具（scenario='reimbursement'）
- `extract_invoice_fields(files)`：OCR + 版面 + LLM 抽取（包装 `ocr_service` + `llm_extract_service` 真实版）。
- `generate_reimbursement(template_ids, fields)`：包装现有 `generate_docs` + Excel 明细。

---

## 5. 专题落地优先级（与 [08 路线图](./08_migration_roadmap.md) 对齐）

| 专题 | 难度 | 依赖 | 说明 |
|---|---|---|---|
| Docx 审查 | 低 | 改名 + 协议映射 + 挂入 TopicLayout | 几乎纯改造，快速见效 |
| 报销助手 | 中 | OCR/Excel 服务 + 真实 LLM | 替换 mock，补 Excel，进度真实化 |
| 人才库 | 中 | Qdrant + embedding + 增量钩子 | 混合检索升级 |
| 制度审查 | 高 | 制度库入库 + RAG + 矛盾检测 | 全新专题，依赖知识库基础设施 |

---

> 上一篇：[06 OCR/Excel](./06_ocr_excel_doc_parsing.md)　|　下一篇：[08 迁移与实施路线图](./08_migration_roadmap.md)
