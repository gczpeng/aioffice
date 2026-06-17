# 02 · 总体架构与框架设计

> AIOffice 统一智能办公平台　|　v1.0　|　2026-06-17

## 1. 系统全景

```
┌──────────────────────────────────────────────────────────────────────┐
│                            浏览器（React SPA）                          │
│  ┌────────────┬───────────────────────────────────────────────────┐  │
│  │  Sidebar    │  主区域（路由驱动）                                   │  │
│  │ 导航+会话    │   / 助手居中对话   ──进入专题──▶  左工作台│右对话栏    │  │
│  │             │   统一对话组件 · 多渲染器 · 可拖拽分栏                  │  │
│  └────────────┴───────────────────────────────────────────────────┘  │
└─────────────────────────┬────────────────────────────────────────────┘
                          │ HTTPS  (REST + SSE 流式)
┌─────────────────────────▼────────────────────────────────────────────┐
│                    FastAPI 网关层（统一入口）                            │
│   /api/agent/route  (意图路由)   /api/agent/chat (统一 SSE Agent 对话)   │
│   /api/topic/*      (各专题 API)   /api/kb/*  (知识库管理)               │
└────────┬──────────────┬──────────────┬───────────────┬────────────────┘
         │              │              │               │
┌────────▼─────┐ ┌──────▼──────┐ ┌─────▼──────┐ ┌──────▼──────┐
│ Agent 引擎   │ │  统一 LLM    │ │  场景注册表  │ │ KB 服务     │
│ + 工具注册表  │ │  抽象层      │ │ (Scenario)  │ │ (RAG 检索)   │
│ (异步)       │ │ DeepSeek/..  │ │ 路由/Prompt  │ │             │
└──┬───────────┘ └─────────────┘ └─────────────┘ └──────┬──────┘
   │ 调用工具                                                   │
┌──▼──────────────────────────────────────────────────────▼──────┐
│                      领域服务（按专题）                            │
│  docx_review   regulation_review   talent_db   reimbursement    │
│  (mammoth/docx) (RAG+矛盾分析)    (图谱+向量)  (模板引擎+OCR)      │
└──┬──────────────────────────────────────────────────────┬──────┘
   │                                                        │
┌──▼──────────────┐  ┌────────────────┐  ┌─────────────────▼──┐
│ 文件解析服务     │  │ OCR 服务        │  │ 数据/存储            │
│ docx/pdf/excel  │  │ PaddleOCR 全套  │  │ SQLite(业务)        │
│ (mammoth/PyMuPDF│  │ + PP-Structure  │  │ Qdrant(向量)         │
│  /openpyxl)     │  │ (图片/PDF/发票)  │  │ 文件系统(uploads)    │
└─────────────────┘  └────────────────┘  └────────────────────┘
```

**三条核心数据通路：**
1. **对话通路**：浏览器 → `/api/agent/chat`（SSE）→ Agent 引擎 →（按场景）调用工具/LLM/KB → 流式回吐事件。
2. **路由通路**：浏览器 → `/api/agent/route` → 场景注册表（关键词 + LLM 分类）→ 返回 `scenario`，前端据此切换布局与左侧工作台。
3. **专题通路**：左侧工作台直接调 `/api/topic/<scenario>/*` 做业务操作（上传/生成/检索），与右侧对话并行。

## 2. 技术选型（确认）

| 层 | 技术 | 现状 | 变更 |
|---|---|---|---|
| 前端 | React 18 + TS + Vite | ✅ 已有 | + react-router-dom、+ 统一 axios 客户端、+ 设计 token、+ 公共组件 |
| 后端框架 | **FastAPI**（原生 async） | Flask 同步 | **迁移**（service 已 async，去伪异步桥） |
| LLM | DeepSeek（deepseek-chat） | ✅ | 收敛为单一 `LLMClient` 抽象，支持多供应商/多模型注册 |
| Embedding | **bge-m3**（本地） | 无 | 新增（sentence-transformers / FlagEmbedding） |
| 向量库 | **Qdrant**（独立服务） | 无 | 新增（docker） |
| OCR | **PaddleOCR 全套** | mock | 新增（PP-OCRv5 + PP-Structure） |
| 文档解析 | mammoth（docx） | ✅ | + PyMuPDF（PDF）、+ openpyxl（Excel）、+ python-docx（写） |
| 业务存储 | SQLite | ✅（专家库/报销） | 复用，按专题分库或同库分前缀 |
| 文件存储 | 本地文件系统 | ✅ | 复用 `backend/data/` |

### 2.1 依赖增量（`backend/requirements.txt`）

```text
# 现有保留
flask==3.1.3                  # 过渡期保留，迁移完成后移除
python-docx==1.1.0            # ⚠️ 现已被使用但未声明，补上
mammoth==1.6.0
openpyxl==3.1.5               # ⚠️ 现已被 expert 模块使用但未声明，补上
beautifulsoup4==4.12.2
httpx==0.28.1
cachetools==5.5.2
python-dotenv==1.0.0

# 新增：Web 框架
fastapi==0.115.*
uvicorn[standard]==0.32.*
python-multipart==0.0.12      # 文件上传

# 新增：知识库
qdrant-client==1.12.*
sentence-transformers==3.3.*  # bge-m3

# 新增：OCR / 文档
paddlepaddle==3.0.*           # 或 paddlepaddle-gpu（视部署机）
paddleocr==2.9.*
pymupdf==1.24.*               # PDF

# 新增：工具（可选）
orjson==3.10.*
```

> `socksio` 现仅 `llm_client` 用，迁入统一 LLM 抽象后保留。

## 3. 模块边界与目录结构

### 3.1 后端（目标）

```
backend/
├── main.py                         # FastAPI app：CORS、挂载所有 router、生命周期（启动向量/OCR）
├── app/
│   ├── core/                       # 【新】平台内核
│   │   ├── llm.py                  # 统一 LLM 抽象（LLMClient + Provider 注册 + 流式）
│   │   ├── agent.py                # Agent 引擎（异步主循环 + 事件流）
│   │   ├── tool_registry.py        # 工具注册表（定义 + 执行器，按 scenario 归属）
│   │   ├── scenario_registry.py    # 场景注册表（路由关键词 + LLM 描述 + Prompt + KB 命名空间）
│   │   ├── events.py               # 统一 SSE 事件 schema（见 04 后端）
│   │   └── sse.py                  # 统一流式响应工具（替代 helpers.make_sse_response）
│   ├── routers/
│   │   ├── agent.py                # 【新】/api/agent/{route,chat}
│   │   ├── topic.py                # 【新】/api/topic/<scenario>/* 聚合分发
│   │   ├── kb.py                   # 【新】/api/kb/* 知识库管理
│   │   ├── expert.py               # 保留（人才库 CRUD/图谱/导入），并入 topic 路由
│   │   ├── reimbursement.py        # 保留（报销），并入 topic 路由
│   │   └── regulation.py           # 【新】制度审查
│   ├── modules/                    # 领域模块（业务逻辑，与框架解耦）
│   │   ├── reimbursement/          # 现有，保留
│   │   ├── regulation/             # 【新】制度审查：rag.py / contradiction.py
│   │   ├── talent/                 # 由 services/expert_* 迁入，规范化
│   │   └── docx_review/            # 【新】把 services/llm_service+document_parser 归入
│   ├── services/                   # 共享服务
│   │   ├── llm_client.py           # 过渡保留，逐步迁入 core/llm.py
│   │   ├── expert_db.py            # 保留（property-graph + FTS5）
│   │   ├── embedding.py            # 【新】bge-m3 封装
│   │   ├── vector_store.py         # 【新】Qdrant 封装（upsert/search/过滤）
│   │   ├── file_parser.py          # 【新】统一文件解析（docx/pdf/excel/image 分发）
│   │   ├── ocr_service.py          # 【新/迁】PaddleOCR 全套，独立可异步
│   │   └── document_parser.py      # 保留（docx→段落ID），被 file_parser 复用
│   └── helpers.py                  # 过渡保留，迁移后移除
├── data/                           # SQLite、上传、模板、输出（现有结构）
└── ocr_service/                    # 【可选独立进程】PaddleOCR 常驻服务（避免每次加载模型）
```

**关键原则**：
- **`core/` 是平台内核**，不依赖任何具体专题；专题在 `modules/` 和 `scenario_registry` 注册自己的工具/Prompt/KB。
- **新增专题不改内核**：注册一个 Scenario + 一个工作台组件 + 一组工具即可。
- `routers/topic.py` 聚合分发，避免每个专题各起一个顶层路由前缀造成入口不统一。

### 3.2 前端（目标）

```
frontend/src/
├── main.tsx
├── App.tsx                         # 瘦身：仅 <Router/> + 全局 Provider
├── routes/                         # 【新】路由配置
├── app/                            # 【新】应用层
│   ├── http.ts                     # 统一 axios 客户端（baseURL/拦截器/错误）
│   ├── theme.css                   # 【新】设计 token（CSS 变量）
│   └── providers.tsx
├── components/
│   ├── shell/                      # 【新】应用外壳：Sidebar / TopBar / SplitPane
│   ├── chat/                       # 【新】统一对话：ChatPanel / MessageList / Composer / RendererRegistry
│   │   └── renderers/              # 多渲染器：Text/Markdown/Thought/ToolCall/ReviewIssue/Table/Chart/Citation/File
│   ├── kb/                         # 【新】知识库管理后台
│   ├── docx_review/                # 由 ReviewWorkspace 重构而来（rw- → 统一）
│   ├── regulation/                 # 【新】制度审查工作台
│   ├── talent/                     # 由 expert/ 重构而来（ed- → 统一）
│   └── reimbursement/              # 保留（rb- 逐步接入 token）
├── hooks/
│   ├── useChat.ts                  # 【新】统一对话 hook（合并 useExpertChat + Assistant 逻辑），SSE
│   ├── useRoute.ts                 # 【新】自动路由 hook
│   ├── useSessions.ts              # 改造：session 真正绑定 scenario，驱动路由
│   └── ...
├── api/                            # 统一 API 层（全部走 app/http.ts）
└── types/
    ├── chat.ts                     # 【新】统一消息 + 事件 + 渲染项类型
    ├── scenario.ts                 # 【新】场景注册（前端镜像）
    └── ...（expert/reimbursement 保留）
```

## 4. 核心抽象

### 4.1 场景注册表（Scenario Registry）—— 统一入口的灵魂

一个 Scenario 声明：身份、如何被路由识别、进入后用什么工具/Prompt/KB、前端挂哪个工作台。

```python
# app/core/scenario_registry.py（示意）
@dataclass
class Scenario:
    id: str                         # 'regulation' | 'talent' | 'reimbursement' | 'docs' | 'assistant'
    title: str                      # 显示名
    keywords: list[str]             # 关键词快路径
    llm_description: str            # 给 LLM 分类的自述："我处理公司制度的合理性、矛盾审查…"
    system_prompt: str | None       # 专题 System Prompt
    tools: list[str]                # 该专题可用的工具名（指向 tool_registry）
    kb_namespaces: list[str]        # 该专题可检索的知识库命名空间
    entry_action: str               # 进入后前端首步动作（如 'ask_upload_materials'）

REGISTRY: dict[str, Scenario] = {
    "assistant":   Scenario(id="assistant", title="智能助手", ...),
    "docs":        Scenario(id="docs", title="Docx 审查", ...),
    "regulation":  Scenario(id="regulation", title="制度审查", ...,
                            kb_namespaces=["policy_kb"], tools=[...]),
    "talent":      Scenario(id="talent", title="人才库", ...,
                            kb_namespaces=["talent_kb"], tools=[...]),
    "reimbursement": Scenario(id="reimbursement", title="报销助手", ...),
}
```

路由器（`/api/agent/route`）与 Agent（`/api/agent/chat`）都消费这张表：
- 路由器：关键词命中 → 命中场景；未命中 → 把所有 `llm_description` 喂给 LLM 做分类。
- Agent：按当前 session 的 scenario 取 `tools` + `system_prompt` + `kb_namespaces` 注入。

### 4.2 工具注册表（Tool Registry）—— Agent 解耦

替代现有 `agent_tools.py` 把工具与 `expert_db` 写死的方式。工具按 scenario 归属，内核只负责调度。

```python
# app/core/tool_registry.py（示意）
@dataclass
class Tool:
    name: str
    description: str
    parameters: dict                # JSON Schema
    scenario: str                   # 归属专题（或 'common'）
    execute: Callable[..., Awaitable[str]]   # 异步执行器

def register(tool: Tool): ...
def tools_for(scenario_id: str) -> list[Tool]:
    return [t for t in ALL if t.scenario in (scenario_id, 'common')]
```

现有 8 个专家工具迁为 `scenario='talent'`；新增报销工具（`extract_invoice_fields`/`generate_reimbursement`，`scenario='reimbursement'`）、制度工具（`search_policies`/`compare_policies`/`detect_contradictions`，`scenario='regulation'`）、通用工具（`parse_file`/`extract_excel`，`scenario='common'`）。

### 4.3 统一 LLM 抽象

收敛现有三套调用路径为单一接口：

```python
# app/core/llm.py（示意）
class LLMProvider(Protocol):
    async def stream(self, messages, tools=None, model=None) -> AsyncIterator[LLMEvent]: ...
    async def embed(self, texts: list[str]) -> list[list[float]]: ...   # 部分供应商支持；否则走本地 embedding 服务

class DeepSeekProvider(LLMProvider): ...   # 复用现有 llm_client 逻辑
# 预留 OpenAIProvider / 本地 Provider

# 全局单例，按 MODEL_REGISTRY 路由
llm = LLMHub(default="deepseek-chat")
```

- 现有 `llm_service.py`（文档审查自建 httpx）与 `expert_llm.py`（多 prompt 路由）都改为调用 `core/llm`。
- DeepSeek 无 embedding → embedding 走独立 `services/embedding.py`（bge-m3），不挂在 LLMProvider 上，避免误导。

## 5. 数据流（关键场景）

### 5.1 自动路由 + 进入专题（对话移到右侧）

```
浏览器输入 "帮我把发票做成差旅报销"
  └─> POST /api/agent/route {message}
        ├─ 关键词命中 'reimbursement' (+子场景 'travel')
        └─ 返回 {scenario:'reimbursement', sub:'travel', confidence:0.9, entry_action}
浏览器：
  ├─ setScenario('reimbursement') → 布局动画：居中对话 → 左工作台│右对话栏
  ├─ 左侧挂载 <ReimbursementWorkspace initialScenario='travel'/>
  └─ 右侧 ChatPanel 保留历史 + 切到 reimbursement 上下文（注入报销工具/Prompt）
```

### 5.2 统一 Agent 对话（多渲染）

```
浏览器 ChatPanel 发送消息（当前 scenario=reimbursement）
  └─> POST /api/agent/chat {session_id, scenario, message, files[]} (SSE)
        Agent 引擎（注入报销 tools + Prompt + KB）：
          thought  ─┐
          tool_call│ 逐一 yield 事件
          tool_result│
          text(delta)│
          item{type:'review_issue'/'table'/'file'...}
          kb_citation
          done
浏览器 RendererRegistry 按 event/item.type 渲染
```

### 5.3 知识库检索增强（制度审查）

```
制度审查场景消息
  └─> Agent 调工具 search_policies(query, filters)
        └─> vector_store.search('policy_kb', embed(query), top_k=8, filters={department,version})
              └─> 返回命中的制度片段 + payload
        Agent 把片段拼入上下文 → LLM 生成审查意见 → item{type:'review_issue', citations:[...]}
```

## 6. 与现状对比（迁移映射）

| 现状 | 目标 | 动作 |
|---|---|---|
| `main.py` Flask app + `helpers.make_sse_response` 伪异步 | FastAPI `StreamingResponse` + async | 重写入口，service 复用 |
| `routers/scenario.py` 关键词硬编码 | `core/scenario_registry.py` + `/api/agent/route`（+LLM 分类） | 升级 |
| `services/agent_tools.py` 绑 expert_db | `core/tool_registry.py` 按 scenario 注册 | 解耦重构 |
| 三套 LLM 调用 | `core/llm.py` 单一抽象 | 收敛 |
| `StreamParser`(JSON数组) + 前端忽略 event | 统一事件 schema + RendererRegistry | 重做协议与渲染 |
| `App.tsx` appMode + display:none | react-router + 按需挂载 | 重构路由 |
| Assistant 单列 / 专家私有右栏 | 统一 SplitPane（左工作台│右对话） | 抽公共布局 |
| 4 套 CSS 无 token | `app/theme.css` token + 公共组件 | 风格收敛 |
| 报销 OCR/LLM mock | PaddleOCR + 真实 LLM + Excel | 补真实能力 |
| 无向量 | Qdrant + bge-m3 + KB 服务 | 新建基础设施 |
| `requirements.txt` 缺 openpyxl/python-docx | 补声明 + 新依赖 | 更新 |

## 7. FastAPI 迁移策略（要点，详见 04/08）

1. **并行期**：新框架与 Flask 共存——新建 `main_fastapi.py`，先承载**新增**的 `/api/agent/*`、`/api/kb/*`，旧 Flask 继续服务现有专题，逐个切流。
2. **服务层零改动复用**：现有 `services/*` 与 `modules/*` 业务函数**已是 async**，迁移主要是把 Flask 路由包装换成 FastAPI 路由，去掉 `helpers.py` 的事件循环桥。
3. **SSE 原生化**：`StreamingResponse(media_type="text/event-stream")` + `async def` 生成器，并发能力由 uvicorn event loop 承载。
4. **切换**：全部路由迁移完成后，下线 Flask、`main.py` 改为 FastAPI，移除 `helpers.py`、`socksio`（若不再需要）。

> 分阶段计划与里程碑见 [08 迁移与实施路线图](./08_migration_roadmap.md)。

---

> 上一篇：[01 产品设计文档](./01_product_prd.md)　|　下一篇：[03 前端框架与交互设计](./03_frontend_design.md)
