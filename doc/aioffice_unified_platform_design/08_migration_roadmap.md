# 08 · 迁移与实施路线图

> AIOffice 统一智能办公平台　|　v1.0　|　2026-06-17
> 覆盖：分阶段里程碑、风险与对策、验收标准、回滚策略。

## 1. 总体策略

- **文档先行**（本轮已完成）：评审通过后进入编码。
- **内核先行、专题后置**：先搭统一内核（路由/对话/渲染/LLM/Agent/KB/OCR），再把现有专题逐个接入。
- **并行过渡**：FastAPI 与 Flask 共存期切流，降低风险；mock 与真实开关并存（`MOCK_OCR`/`MOCK_LLM`），可随时回退。
- **价值前置**：先做"看得见的统一"（入口/导航/右侧对话/风格），再做"看不见的能力"（KB/OCR/Excel 真实化）。

## 2. 阶段划分

### 阶段 0：评审与基建（0.5 周）
- [ ] 设计文档评审、定稿。
- [ ] 仓库分支策略：`feature/unified-platform`。
- [ ] 补 `requirements.txt` 缺失依赖（openpyxl、python-docx）；统一 `.env.example`。
- [ ] docker-compose：Qdrant + OCR 服务骨架。

### 阶段 1：前端统一壳（1.5 周）—— "看得见的统一"
- [ ] `app/theme.css` 设计 token + 全局硬编码色值替换。
- [ ] `app/http.ts` + `app/sse.ts` 统一客户端（消除 3 处 baseURL 重复）。
- [ ] react-router 接入 + `<Shell>`/`<Sidebar>` 导航（解决回不去）。
- [ ] `<SplitPane>` 公共组件（抽自专家库）+ `<TopicLayout>` 布局态。
- [ ] `<ChatPanel>` + `useChat` 统一对话（合并 Assistant 与 Expert 两套，SSE 按 event 分发）。
- [ ] **丝滑过渡**：居中对话 ↔ 左工作台│右对话栏动画。
- [ ] 多渲染器 v1：text / markdown / thought / tool_call / tool_result。
- **验收**：首页可对话；4 专题入口可切换；对话窗丝滑移到右侧；风格统一（无裸 `button` 选择器，色值全 token）。

### 阶段 2：后端内核（FastAPI + 统一 LLM + Agent + 协议）（2 周）
- [ ] `core/config.py` + `core/llm.py` 统一 LLM（收 `llm_service`/`expert_llm`）。
- [ ] FastAPI 入口（`main_fastapi.py`）+ `/api/agent/route`（关键词 + LLM 分类）。
- [ ] `core/scenario_registry.py` 替代 `scenario.py`。
- [ ] `core/tool_registry.py` + 迁移 8 个专家工具。
- [ ] 统一 SSE 事件协议 + `/api/agent/chat`。
- [ ] `core/agent.py`（统一截断、token 预算、工具卡片事件）。
- [ ] 前端 `useChat` 对齐新协议；多渲染器 v2：review_issue / table / chart / citation / file。
- **验收**：自动路由准确率 ≥ 90%（抽测）；统一对话流式 + 多渲染可用；Flask 旧接口仍并行可用。

### 阶段 3：知识库基础设施（1.5 周）
- [ ] `embedding.py`（bge-m3）+ `vector_store.py`（Qdrant）。
- [ ] 通用 chunker（by_section / by_record / 滑窗）+ FileParser 接入（依赖阶段 4 的 FileParser，可并行）。
- [ ] KB 管理 API（`/api/kb/*`）+ 管理后台 UI。
- **验收**：可批量入库；检索调试可用；检索延迟 < 300ms。

### 阶段 4：OCR / Excel / 文档解析（2 周，可与阶段 3 并行）
- [ ] 独立 OCR 微服务（PaddleOCR 文字识别）+ FileParser + ImageParser。
- [ ] PdfParser（PyMuPDF + 扫描页 OCR）+ ExcelParser（读）。
- [ ] 报销 `ocr_service`/`llm_extract_service` 接真实（替换 mock）。
- [ ] PP-Structure 版面/表格 + 发票结构化。
- [ ] Excel 生成（报销明细 xlsx）+ python-docx 章节结构化。
- **验收**：真实发票识别字段准确率 ≥ 85%；PDF/Excel 可解析；解析结果缓存生效。

### 阶段 5：专题接入（2.5 周，可分散并行）
- [ ] **Docx 审查**（改名 + 协议映射 + 挂入 TopicLayout）—— 最快见效。
- [ ] **报销助手**（真实 OCR/LLM + Excel + 进度真实化）。
- [ ] **人才库**（向量升级 + 混合检索 + 增量钩子）。
- [ ] **制度审查**（制度库入库 + RAG + 矛盾检测）—— 依赖阶段 3。
- **验收**：四个专题端到端可用；专题工作台与右侧对话联动；旅程 A-D 跑通。

### 阶段 6：收尾与下线（1 周）
- [ ] 逐个旧 Flask 路由迁 FastAPI，下线 Flask + `helpers.py`。
- [ ] 移除并行期双框架、`socksio`（若不再需要）。
- [ ] 可观测完善（日志/健康检查/指标）。
- [ ] 全量回归 + 文档更新（README/部署说明）。
- **验收**：单后端框架；非功能指标达标（首字 < 1.5s、≥50 并发流式、OCR/检索延迟达标）。

**总周期估算：约 10–11 周**（按 1–2 后端 + 1 前端小团队，并行优化后可压缩）。

## 3. 里程碑与交付物

| 里程碑 | 交付物 |
|---|---|
| M1 统一前端壳 | 统一入口/导航/右侧对话/风格（阶段 1） |
| M2 统一后端内核 | 自动路由 + 统一 Agent/对话/多渲染（阶段 2） |
| M3 知识库 + 解析 | KB 管理 + OCR/Excel 真实化（阶段 3–4） |
| M4 四专题上线 | Docx/报销/人才/制度 全部接入（阶段 5） |
| M5 平台收敛 | 单框架、下线旧码、达标（阶段 6） |

## 4. 风险与对策

| 风险 | 等级 | 对策 |
|---|---|---|
| **PaddleOCR 部署重**（paddle 体积大、CPU 慢、模型加载慢） | 高 | 独立 OCR 微服务常驻 + 模型预热；确认 GPU；CPU 降级并发；异步队列 + 缓存 |
| **FastAPI 迁移面广**（入口/SSE/路由全换） | 中 | 并行期双框架共存切流；service 层零改动复用；逐路由迁移 |
| **知识库冷启动**（无制度/人才语料） | 中 | 提供批量入库工具 + 管理 UI；先用 FTS5/全量灌过渡 |
| **Embedding/向量运维新增** | 低 | docker-compose 一键起；数据卷备份；降级为 FTS5 |
| **意图路由误判**（自动进错专题） | 中 | 置信度阈值 + 低置信追问澄清；用户可手动切换；记录误判样本迭代关键词/描述 |
| **前后端协议不同步**（SSE 事件 schema 变更） | 中 | 事件 schema 进 `core/events.py` 单一来源；前后端类型同源（可生成） |
| **mock→真实 回归**（报销字段链路） | 中 | 保留 `MOCK_*` 开关，可一键回退；字段级测试集 |
| **多模型/供应商 未实现** | 低 | 首版只 DeepSeek；预留 Provider 抽象，二期接 |
| **数据安全/敏感外发** | 中 | OCR/向量/embedding 全本地；LLM 可配代理与脱敏；制度入库可选去敏 |

## 5. 验收标准（汇总，对应 [01 PRD §8/9](./01_product_prd.md)）

- **统一入口**：任一专题可 ≤1 次点击回首页；URL 可分享/刷新恢复。
- **自动路由**：意图分类准确率 ≥ 90%；低置信有澄清。
- **右侧对话**：进入专题对话丝滑过渡，上下文不丢；工作台↔对话联动。
- **风格统一**：四套 CSS 收敛到 token + 公共组件；公共组件复用率 ≥ 70%。
- **多渲染**：思维链/工具卡片/审查意见/表格/图表/引用/文件均可渲染。
- **OCR**：真实发票字段准确率 ≥ 85%；PDF/Excel 可解析。
- **制度审查**：意见 100% 带引用；矛盾检出召回率 ≥ 80%。
- **知识库**：检索延迟 < 300ms；动态入库/增量/重建可用。
- **性能**：首字 < 1.5s；≥50 并发流式。

## 6. 回滚策略

- **Feature flag / 开关**：`MOCK_OCR`/`MOCK_LLM`、`USE_FASTAPI`、`KB_ENABLED`、`AUTO_ROUTE_ENABLED` 等环境开关，任一能力出问题可快速关闭回退到旧路径。
- **双框架并行期**：FastAPI 出问题可切回 Flask 路由（反代按路径分流）。
- **向量服务降级**：Qdrant/embedding 不可用 → 制度/人才降级 FTS5 + 提示。
- **专题灰度**：专题按 scenario 开关逐个上线，一个专题异常不影响其他。
- **数据备份**：SQLite + Qdrant 数据卷 + uploads 定期备份，支持回滚到入库前。

## 7. 后续演进（二期，不在本期范围）

- RBAC 权限模型（用户/管理员/部门范围）。
- 知识库版本时间旅行（按生效期检索历史制度）。
- 多模型/多供应商 LLM 路由（OpenAI/本地模型）。
- 协作与分享（会话/审查报告分享）。
- 移动端适配。
- 模板中心（统一管理 Docx/Excel 模板，跨专题复用）。
- 制度全生命周期（起草→审查→发布→废止→归档）。

---

> 上一篇：[07 专题工作台](./07_topic_workspaces.md)　|　回到：[README 索引](./README.md)
