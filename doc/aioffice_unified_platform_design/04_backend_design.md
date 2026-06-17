# 04 · 后端框架设计

> AIOffice 统一智能办公平台　|　v1.0　|　2026-06-17
> 覆盖：FastAPI 迁移、统一 LLM 抽象、Agent 引擎重构 + 工具注册表、场景注册表、统一 SSE 事件协议。

## 1. 现状与问题（后端）

- Flask 同步（`main.py:22`）+ `helpers.make_sse_response` 每请求新建事件循环（`helpers.py:18`）伪造异步 SSE → 流式并发弱。
- 三套 LLM 调用：`LLMClient`（最完整，Agent 用）/ `llm_service.stream_review_results`（文档审查自建 httpx，重复定义 DeepSeek 常量、不走代理）/ `expert_llm`（多 prompt 路由，全量灌库）。DeepSeek 常量散落三处，改一处不全局生效。
- `agent_engine.py`：8 步主循环，工具调用串行，**无 token 预算**，`tool_result` 截断两处不一致（`:81` `[:2000]` vs `:99` `[:4000]`）。
- `agent_tools.py`：8 个工具**全部绑死 `expert_db`**，新增专题需改内核文件。
- `scenario.py`：纯关键词命中、无 LLM 兜底、命中优先级写死在 `if` 顺序，`next_action` 是字符串约定无执行器；只有报销工作台调用它。
- `stream_parser.py` 强耦合"JSON 数组 + id 字段"，只服务文档审查。
- `requirements.txt` 缺 `openpyxl`、`python-docx`（已被使用）。

## 2. FastAPI 迁移

### 2.1 入口

```python
# main.py（目标）
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
from app.core.vector_store import init_vector_store
from app.services.ocr_service import init_ocr

@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_vector_store()      # 连接 Qdrant、预热 collection
    init_ocr()                      # 预加载 PaddleOCR 模型（或连 OCR 微服务）
    yield

app = FastAPI(title="AIOffice Unified API", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=[...], ...)
app.include_router(agent_router,    prefix="/api/agent")
app.include_router(topic_router,    prefix="/api/topic")
app.include_router(kb_router,       prefix="/api/kb")
# 旧专题路由过渡期保留
app.include_router(expert_router,   prefix="/api/expert")
app.include_router(reimbursement_router, prefix="/api/reimbursement")
```

### 2.2 原生 SSE

替代 `helpers.make_sse_response` 的伪异步桥：

```python
from fastapi.responses import StreamingResponse

@router.post("/chat")
async def agent_chat(req: ChatRequest):
    async def event_stream():
        async for ev in agent.run(req):          # agent.run 是原生 async 生成器
            yield f"event: {ev.type}\ndata: {ev.json()}\n\n"
        yield "event: done\ndata: {}\n\n"
    return StreamingResponse(event_stream(), media_type="text/event-stream")
```

- service 层（`agent_engine`/`llm_client`/`expert_*`）**已是 async**，迁移主要是路由层换装，业务函数零改动复用。
- 并发由 uvicorn event loop 承载，单机可支撑数十并发流式。

### 2.3 过渡策略（并行期）

1. 新增 `main_fastapi.py`，承载 `/api/agent/*`、`/api/kb/*`、`/api/regulation/*` 等新能力。
2. 现有 Flask `main.py` 继续服务 `/api/review`、`/api/expert/*`、`/api/reimbursement/*`。
3. 前端按 API 版本切换 baseURL，或用 nginx/反代按路径分流。
4. 逐个把旧 Flask 路由迁成 FastAPI APIRouter，迁完即下线 Flask + `helpers.py`。

## 3. 统一 LLM 抽象（`app/core/llm.py`）

收敛三套路径。

```python
class LLMEvent(TypedDict): ...   # 见 §6 事件 schema 的子集（thought/text/tool_call/...）

class LLMProvider(Protocol):
    name: str
    async def stream(self, messages, tools=None, model=None) -> AsyncIterator[LLMEvent]: ...
    async def call(self, messages, tools=None, model=None) -> str: ...

class DeepSeekProvider(LLMProvider):
    # 复用现有 llm_client.py 的增量累积逻辑（stream/tool_calls/reasoning_content）
    # 统一读 DEEPSEEK_API_KEY/BASE_URL/MODEL（唯一一处）
    ...

class LLMHub:
    def __init__(self, default_model): self.providers = {...}; self.default = default_model
    async def stream(self, messages, *, model=None, tools=None): ...
    async def call(self, messages, *, model=None, tools=None): ...

llm = LLMHub(default_model="deepseek-chat")
```

- 文档审查 `llm_service.stream_review_results` → 改调 `llm.stream(...)`（保留其 JSON 输出约束在专题 Prompt 里）。
- 专家库 `expert_llm` 的多 action prompt 路由 → 拆为 Agent 工具调用（首选）或保留为专题辅助函数但底层调 `llm`。
- **Embedding 不挂这里**（DeepSeek 无 embedding），独立在 `services/embedding.py`（bge-m3）。

**多模型/多供应商**：预留 `OpenAIProvider` 等，通过 `MODEL_REGISTRY` 配置路由（如 `deepseek-chat`→DeepSeek、`gpt-4o`→OpenAI）。首版只实现 DeepSeek。

## 4. Agent 引擎重构（`app/core/agent.py`）

### 4.1 目标
- 解耦专题：工具来自工具注册表，按 session 的 scenario 取子集。
- 原生异步、可中断（`asyncio.CancelledError`）、可观测。
- 一致截断、token 预算、可选并行工具调用。

### 4.2 主循环（示意）

```python
class Agent:
    def __init__(self, llm, scenario: Scenario, history, kb):
        self.llm, self.scenario, self.history, self.kb = llm, scenario, history, kb
        self.tools = tool_registry.tools_for(scenario.id)   # 按 scenario 取工具
        self.max_steps = 8
        self.token_budget = 12000

    async def run(self, user_msg, files=[]) -> AsyncIterator[Event]:
        messages = build_messages(self.scenario.system_prompt, self.history, user_msg, files)
        for step in range(self.max_steps):
            tool_called = False
            async for ev in self.llm.stream(messages, tools=self.tools.defs()):
                yield ev                                   # thought / text / tool_call
                if ev.type == 'tool_call':
                    tool_called = True
                    result = await self.tools.execute(ev.name, ev.args, ctx=self.context)
                    yield Event(type='tool_result', ...)
                    messages.append(tool_msg(ev, result, MAX_RESULT=4000))   # 统一截断
                    if budget_exceeded: break
            if not tool_called: break                      # 无工具调用 = 给出最终答案
        yield Event(type='done')
```

**修复点**：
- 截断统一为常量 `MAX_RESULT`（消除 `[:2000]` vs `[:4000]` 不一致）。
- `tool_result` 与 `tool_call` 作为**独立事件** yield（前端可渲染工具卡片），替代现状前端黑盒。
- token 预算：累计输入+输出 token，超限则注入"请收敛"提示或停止。
- 可选并行：当模型一次返回多个 tool_calls 时并发执行（`asyncio.gather`）。

### 4.3 上下文对象

工具执行器统一接收 `ToolContext`：含 `session_id`、`scenario`、`kb`（知识库句柄）、`files`（本次上传）、`user`。工具不直接 import 业务 DB，而是通过 context 注入的 repo 句柄，便于解耦与测试。

## 5. 工具注册表（`app/core/tool_registry.py`）

替代 `agent_tools.py` 把工具与 `expert_db` 写死。

```python
@dataclass
class Tool:
    name: str
    description: str
    parameters: dict                       # JSON Schema（喂给 LLM function-calling）
    scenario: str                          # 'common' | 'talent' | 'regulation' | 'reimbursement' | 'docs'
    async def execute(args, *, ctx) -> str: ...

_REGISTRY: dict[str, Tool] = {}

def register(tool: Tool): _REGISTRY[tool.name] = tool

def tools_for(scenario_id: str) -> list[Tool]:
    return [t for t in _REGISTRY.values() if t.scenario in ('common', scenario_id)]
```

### 5.1 工具清单（目标）

| scenario | 工具 | 来源 |
|---|---|---|
| common | `parse_file`（统一文件解析：docx/pdf/excel/image） | 新（见 [06](./06_ocr_excel_doc_parsing.md)） |
| common | `extract_excel`（Excel 内容提取与分析） | 新 |
| talent | `search_experts` `get_expert_detail` `get_expert_relations` `find_path` `analyze_skills` `get_graph_stats` `get_centrality` `get_communities` | 现有 8 个迁入 |
| talent | `semantic_search_experts`（向量语义检索） | 新（接 KB） |
| regulation | `search_policies`（语义检索制度库） | 新 |
| regulation | `compare_policies`（两份/多份制度交叉比对） | 新 |
| regulation | `detect_contradictions`（矛盾/冲突/重复检测） | 新 |
| reimbursement | `extract_invoice_fields`（OCR+LLM 抽取发票字段） | 新（接 OCR/LLM） |
| reimbursement | `generate_reimbursement`（按模板生成报销材料） | 现有 `generate_docs` 包装 |
| docs | （Docx 审查走专题 Prompt，不强依赖工具；可选 `parse_docx_sections`） | 复用 |

> 工具实现仍可调用现有 `expert_db`/`reimbursement`/`regulation` 服务，只是**归属与注册**统一到注册表，内核不再写死。

## 6. 场景注册表 + 自动路由

### 6.1 场景注册表（`app/core/scenario_registry.py`）

见 [02 §4.1](./02_overall_architecture.md)。每个 Scenario 声明 `keywords` / `llm_description` / `system_prompt` / `tools` / `kb_namespaces` / `entry_action`。

### 6.2 路由端点 `/api/agent/route`

```python
@router.post("/route")
async def route_intent(req: RouteRequest) -> RouteResult:
    msg = req.message
    # 1) 关键词快路径
    hit = match_keywords(msg, REGISTRY)          # 返回 (scenario_id, sub, score)
    if hit and hit.score >= KW_THRESHOLD:
        return finalize(hit)
    # 2) LLM 分类兜底
    scenario_id = await llm_classify(msg, REGISTRY)   # 把各 scenario.llm_description 喂给 LLM
    confidence = ...
    if confidence < MIN_CONFIDENCE:
        return RouteResult(scenario='assistant', confidence, next_action='ask_clarify')
    return finalize(scenario_id)
```

- `match_keywords` 替代现有 `scenario.py` 的顺序 `if`，由各 Scenario 自带 `keywords`，**优先级可配**（报销/制度/人才/文档），歧义时落 LLM。
- `llm_classify`：构造"候选专题清单 + 用户意图"的少量 prompt，让 LLM 输出 `{scenario, reason}`，轻量、可缓存。
- 返回 `RouteResult{scenario, sub_scenario, confidence, next_action}`，`next_action` 仍为约定字符串，但由前端 `entry_action` 解释器统一消费（替代现状散落在各工作台）。

### 6.3 统一 Agent 对话 `/api/agent/chat`

```python
@router.post("/chat")
async def agent_chat(req: ChatRequest):
    scenario = REGISTRY[req.scenario or 'assistant']
    history = load_session(req.session_id)
    agent = Agent(llm, scenario, history, kb=KB(scenario.kb_namespaces))
    async def stream():
        async for ev in agent.run(req.message, req.files):
            yield sse_pack(ev)
    return StreamingResponse(stream(), media_type="text/event-stream")
```

## 7. 统一 SSE 事件协议

替代 `stream_parser.py`（仅 JSON 数组）与前端"丢弃 event"。**所有流式端点（agent chat、docx review、制度审查）共用一套事件 schema**。

### 7.1 事件类型

| event | data 关键字段 | 前端渲染 |
|---|---|---|
| `meta` | `{scenario, session_id, model}` | 会话头信息 |
| `thought` | `{text}` | 可折叠思维链 |
| `text` | `{delta}` | 追加正文（文本/markdown） |
| `tool_call` | `{tool, args, call_id}` | 工具调用卡片（运行中） |
| `tool_result` | `{call_id, summary, detail?}` | 工具结果（成功/失败） |
| `item` | `{type:'review_issue'\|'table'\|'chart'\|'file'..., ...}` | 结构化渲染块（见前端 RendererRegistry） |
| `kb_citation` | `{source, snippet, score, doc_id, anchor?}` | 知识库引用块 |
| `route` | `{scenario, sub, confidence, next_action}` | 路由决策（可嵌入对话流） |
| `error` | `{message, code}` | 错误 |
| `done` | `{stats?}` | 结束 |

```text
event: thought
data: {"text":"先检索公司差旅与招待制度..."}

event: tool_call
data: {"tool":"search_policies","args":{"query":"差旅 招待 标准"},"call_id":"c1"}

event: tool_result
data: {"call_id":"c1","summary":"命中 5 条制度片段"}

event: item
data: {"type":"review_issue","severity":"high","category":"制度冲突","quote":"差旅住宿 500/晚","suggestion":"与招待办法 §12 的 800/晚 存在口径冲突","ref":"policy_2024_差旅#s3"}

event: kb_citation
data: {"source":"《差旅管理办法》v2024","snippet":"...","score":0.91,"doc_id":"policy_12","anchor":"s3"}

event: done
data: {"stats":{"steps":3,"tokens":1840}}
```

### 7.2 向后兼容
- 文档审查现有 `{type:thought|item|done|raw_text}`（`llm_service.py`）映射到新协议：`thought→thought`、`item→item(type:'review_issue')`、`done→done`。
- 专家库 Agent 现有事件映射：`thought/text/tool_call/tool_result/done` 直接对齐。
- 前端 `useChat` 按 `event:` 行分发，**不再忽略**。

## 8. 配置与可观测

- 配置统一进 `app/core/config.py`（pydantic-settings）：`DEEPSEEK_*`、`QDRANT_URL`、`OCR_*`、`EMBEDDING_MODEL`、`KB_*`，替代散落的 `os.getenv`。
- 结构化日志（`structlog` 或简单 json log）：路由决策、工具调用、检索命中数、OCR 耗时、LLM token/耗时/模型。
- 健康检查 `/api/health`：探活 LLM/向量/OCR 三大依赖，任一降级时标记 `degraded`。

## 9. 后端改造清单（落地优先级）

1. `core/config.py` + `core/llm.py` 统一 LLM（先收 `llm_service`/`expert_llm`）。
2. FastAPI 入口 + `/api/agent/route` + `/api/agent/chat`（并行期，与 Flask 共存）。
3. `core/tool_registry.py` + 迁移 8 个专家工具 + 新增 common/regulation 工具骨架。
4. `core/scenario_registry.py` 替代 `scenario.py`。
5. 统一 SSE 事件协议 + 前端 `useChat` 对齐。
6. Agent 引擎迁 `core/agent.py`（统一截断、token 预算、工具卡片事件）。
7. 逐个旧 Flask 路由迁 FastAPI，下线 Flask/`helpers.py`。

---

> 上一篇：[03 前端设计](./03_frontend_design.md)　|　下一篇：[05 知识库设计](./05_knowledge_base.md)
