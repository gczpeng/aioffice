# 05 · 知识库设计

> AIOffice 统一智能办公平台　|　v1.0　|　2026-06-17
> 覆盖：Qdrant + bge-m3、文档解析与 chunking、**制度库**与**人才库**构建、RAG 检索增强、动态增量索引、KB 管理 API。
> 对应需求 7「支持专用知识库建设（动态）」、制度审查与人才库的核心检索基础。

## 1. 现状与目标

- 全仓**零向量/embedding/RAG**。专家库"检索"= `serialize_persons_brief()` 把全库序列化塞进 prompt（`expert_llm.py:139,177`），10 人尚可，上百人必爆。
- 文档审查的"对照标准"只是单个 docx（`main.py` 的 `standard_file_id`），无多文档/版本/检索能力。
- 目标：建**两个专用知识库**——制度库（全公司制度文件）、人才库（人才档案）——支持**语义检索 + payload 过滤 + 动态增量更新**，作为 RAG 的检索层。

## 2. 技术选型

### 2.1 向量库：Qdrant（独立服务）

- 部署：`docker-compose` 起一个 Qdrant 容器（默认端口 6333），数据卷持久化。
- 为什么 Qdrant：payload 过滤能力强（按 `department`/`version`/`category`/`effective_date` 过滤制度）、Rust 实现性能好、支持 dense(+sparse) 混合、本地与云皆可、Python 客户端成熟。
- Collection 粒度：**按知识库**分 collection（`policy_kb`、`talent_kb`），而非全库一个 collection，便于隔离与独立治理。

```yaml
# docker-compose.yml（片段）
services:
  qdrant:
    image: qdrant/qdrant:v1.12.*
    ports: ["6333:6333"]
    volumes: ["./data/qdrant:/qdrant/storage"]
```

### 2.2 Embedding：bge-m3（本地）

- 模型：`BAAI/bge-m3`（sentence-transformers 加载），1024 维 dense；可选启用 sparse/colbert 提升召回。
- 为什么：中文优化、CPU 可跑（首版）、本地化（敏感数据不出域）、一句多语种友好。
- 封装 `app/services/embedding.py`：单例加载模型，`embed(texts) -> list[list[float]]`，批量编码。

```python
# app/services/embedding.py（示意）
class Embedder:
    def __init__(self, model_name="BAAI/bge-m3"):
        from sentence_transformers import SentenceTransformer
        self._m = SentenceTransformer(model_name)
    def embed(self, texts: list[str]) -> list[list[float]]:
        return self._m.encode(texts, normalize_embeddings=True).tolist()

embedder = Embedder()   # 进程内单例，启动时加载
```

### 2.3 向量库封装（`app/services/vector_store.py`）

```python
class VectorStore:
    async def upsert(self, collection, points: list[Point]): ...      # Point{id, vector, payload}
    async def search(self, collection, query_vec, top_k=8, filters=None) -> list[Hit]: ...
    async def delete(self, collection, ids=..., filters=...): ...
    async def ensure_collection(self, collection, dim=1024): ...
```

- `filters` 透传 Qdrant payload 过滤（如 `{"must":[{"key":"department","match":{"value":"财务部"}}]}`）。
- 命中返回 `Hit{id, score, payload}`，payload 含原文片段 + 来源元数据。

## 3. 通用知识库流水线

```
原始文件(docx/pdf/excel/文本)
   │
   ▼  FileParser（见 06）
结构化内容 + 元数据（标题/章节/部门/版本/生效期/来源）
   │
   ▼  Chunker（按语义单元切片）
chunks: [{text, metadata, source, anchor}]
   │
   ▼  Embedder（bge-m3）
vectors
   │
   ▼  VectorStore.upsert(collection, points)
Qdrant collection（可检索 + 可过滤）
```

### 3.1 Chunking 策略（关键）

不同知识库用不同切片粒度：

| 知识库 | 切片单元 | 理由 |
|---|---|---|
| 制度库 | **按章节/条款**切（优先用文档标题层级 + 编号），每片带 `section_path`、`clause_no` | 制度审查需要精确到"第X章第Y条"，便于引用与矛盾定位 |
| 人才库 | **按人**切（一人一片：姓名+领域+研究方向+成果+经历拼接），另存结构化字段到图谱 | 人才检索天然以人为单位；结构化关系走图谱 |

**通用 chunker** 支持两种模式：
- `by_section`：解析时保留标题层级（docx 用 `python-docx` 的 heading；pdf 用 PyMuPDF 的字号/字体启发式或 PP-Structure 标题块），按标题切，片间重叠 1-2 句避免断裂。
- `by_record`：按记录边界切（一行/一对象）。
- 兜底：固定长度（如 512 字）+ 10% 重叠的滑窗，保证不丢。

**元数据 payload**（用于过滤与引用）：
```json
{
  "doc_id": "policy_2024_差旅",
  "title": "差旅管理办法",
  "section_path": "第三章 > 住宿标准",
  "clause_no": "§3.2",
  "department": "财务部",
  "version": "v2024",
  "effective_date": "2024-01-01",
  "category": "差旅",
  "source_file": "差旅管理办法.docx",
  "anchor": "p_42",            // 对应文档段落/锚点
  "text": "..."
}
```

### 3.2 检索增强（RAG）

```
用户问题 / Agent 查询
   │
   ▼ embed(query)
query_vec
   │
   ▼ VectorStore.search(collection, query_vec, top_k, filters=上下文过滤)
hits（top-K 片段 + payload）
   │（可选）混合检索：向量 + 关键词(FTS5) 加权融合 / 互补充
   ▼
拼入 Agent 上下文 / Prompt → LLM 生成带引用的答案
```

- **混合检索**：制度库/人才库可同时用 Qdrant 向量 + 现有 SQLite FTS5（专家库已有）做关键词补充，取并集按分数归一化。首版可先纯向量，二期加关键词融合。
- **引用回传**：检索命中的片段作为 `kb_citation` 事件发给前端，渲染为可点击引用（定位回原文锚点）。

## 4. 制度库（policy_kb）—— 制度审查专题的检索层

### 4.1 入库
- 来源：公司全部制度文件（docx/pdf/扫描件）。经 FileParser（docx→章节；pdf→PyMuPDF 文本或 OCR）→ `by_section` chunker → embed → upsert `policy_kb`。
- 批量入库：复用 `import_experts.py` 的范式写一个 `import_policies.py`（CLI）+ `/api/kb/policy/ingest`（Web）。
- 元数据：制度必有 `title/department/version/effective_date/category`，入库时尽量自动抽取（标题/页眉/首段），缺失时让管理员补。

### 4.2 检索用途（制度审查）
1. **合理性/合规审查**：对待审制度草案，检索相关现行制度片段作为上下文，LLM 出具带引用的意见。
2. **矛盾/冲突/重复检测**：对待审制度，检索语义相近的现行条款，两两 LLM 比对是否矛盾/重复/口径不一致，输出矛盾矩阵。
3. **交叉比对**：用户指定两份/多份制度，取各自相关条款做对照表（多渲染：表格 + 引用）。

### 4.3 矛盾检测算法（`modules/regulation/contradiction.py`）
```
输入：待审制度 D
1. 对 D 的每个关键条款 c，向量检索 top-K 相近现行条款 {c_i}
2. 对每对 (c, c_i)，LLM 判定关系 ∈ {一致/矛盾/重复/缺口/口径不一致}，给依据
3. 聚合为矛盾矩阵 + 严重度，输出 review_issue 块（带 kb_citation）
```
- 控制成本：只对"金额/标准/期限/职责/流程"等易冲突字段触发深度比对（规则预筛 + LLM 确认）。

## 5. 人才库（talent_kb）—— 人才库专题的语义检索层

### 5.1 双层模型：图谱（结构）+ 向量（语义）
- **图谱层**（保留现有 `expert_db.py`）：person/skill/org/project 关系，精确查询、关系网络、中心性。
- **向量层**（新增）：每人 profile 文本（姓名+领域+方向+研究方向+成果+经历）embed 入 `talent_kb`，payload 带 `node_id`（关联图谱节点）、`techDomain` 等。

### 5.2 混合检索
- 语义模糊（"雷达隐身背景"）→ 向量检索 `talent_kb` top-K → 拿 `node_id` 回图谱取详情/关系。
- 精确结构（"XX 机构的高级工程师"）→ 图谱查询。
- Agent 工具 `semantic_search_experts`（向量）与现有 `search_experts`（FTS5）并存，LLM 按需调用。
- **替代"全量灌库"**：`serialize_persons_brief()` 改为"向量检索 top-K 后仅序列化命中专家"，彻底解决扩展性。

### 5.3 入库与增量
- 新增/编辑专家节点 → 触发**增量索引**：重新拼接该人 profile → embed → upsert（同 `node_id` 覆盖）。
- 复用现有 `create_node`/`update_node` 入口，加 KB 同步钩子（类似 FTS5 触发器的思路，但在应用层）。

## 6. 动态更新与治理（需求 7 的核心）

| 能力 | 说明 |
|---|---|
| **动态入库** | 管理员随时上传新制度/新人才 → 解析 → 切片 → embed → upsert，**无需重建全库** |
| **增量索引** | 单文档/单记录更新只重算自身向量；删除时按 payload/doc_id 批量删 |
| **版本治理** | 同一制度新版本入库时，旧版本 `superseded=true`（保留可检索或按 `effective_date` 过滤），支持"按生效期检索历史制度"（二期） |
| **重建索引** | 换 embedding 模型/改 chunk 策略时，提供全量重建（异步任务 + 进度） |
| **命名空间/权限** | payload 带 `department`/`scope`，检索时按用户范围过滤（二期 RBAC） |

## 7. KB 管理 API（`/api/kb/*`）—— 知识库管理后台

| Method | Path | 用途 |
|---|---|---|
| GET | `/api/kb/collections` | 列出知识库（policy_kb/talent_kb）+ 统计（点数、维度、最近更新） |
| POST | `/api/kb/{collection}/ingest` | 上传文件批量入库（docx/pdf/excel） |
| POST | `/api/kb/{collection}/ingest-record` | 入库单条记录（如手动加专家/制度） |
| POST | `/api/kb/{collection}/search` | 调试检索（query + filters + top_k），返回命中片段，供管理后台验证 |
| DELETE | `/api/kb/{collection}/documents/{doc_id}` | 删除某来源文档的全部片段 |
| POST | `/api/kb/{collection}/rebuild` | 全量重建（异步，返回 task_id） |
| GET | `/api/kb/tasks/{task_id}` | 重建/入库任务进度 |

对应前端 `components/kb/` 管理后台：知识库列表、入库（拖拽上传）、检索调试、文档管理（列表/删除/重建）。

## 8. 优雅降级与安全

- **降级**：Qdrant 或 embedding 服务不可用时，制度审查/人才库降级为"FTS5 关键词 + 提示检索不可用"，而非整体报错。
- **安全**：制度/人才/发票等敏感数据**全程本地**（OCR 本地、向量本地、embedding 本地）；只有 LLM 调用出域，且可配代理与脱敏（如制度入库前可选去除真实人名/金额）。
- **备份**：Qdrant 数据卷 + SQLite 定期备份（纳入运维脚本）。

## 9. 落地优先级

1. Qdrant docker + `embedding.py` + `vector_store.py` 基础设施。
2. 通用 chunker（`by_section` + `by_record` + 滑窗兜底）+ FileParser 接入（依赖 [06](./06_ocr_excel_doc_parsing.md)）。
3. 制度库：`import_policies` 入库 + `search_policies` 工具 + 制度审查 RAG。
4. 人才库：profile 向量化 + 增量钩子 + `semantic_search_experts` 工具。
5. KB 管理 API + 管理后台 UI。
6. 矛盾矩阵、混合检索、版本时间旅行（二期）。

---

> 上一篇：[04 后端设计](./04_backend_design.md)　|　下一篇：[06 OCR/Excel/文档解析](./06_ocr_excel_doc_parsing.md)
