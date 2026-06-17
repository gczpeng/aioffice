# 03 · 前端框架与交互设计

> AIOffice 统一智能办公平台　|　v1.0　|　2026-06-17
> 覆盖：路由方案、统一入口、自动路由（前端侧）、**对话窗丝滑移到右侧**、设计 token 系统、统一对话组件、**多渲染器**、组件/API 收敛。

## 1. 现状与问题（前端）

- 无 react-router，`App.tsx:30` 用内存 `appMode`，4 个重工作台常驻 DOM + `display:none`；刷新即丢、无 URL。
- `Sidebar.tsx` **无导航入口**，进专题后只能靠工作台"返回"按钮。
- 两种对话：Assistant（单列、HTTP）vs 专家库 `ExpertAIPanel`+`useExpertChat`（SSE 流式），不互通；`AssistantMessage` 与 `ChatMessage` 两套类型。
- "对话移到右侧"**未实现**：Assistant 居中单列；报销是"对话在上工作台在下"纵向堆叠；专家/文档整页替换对话消失。
- 4 套 CSS（`rw-`/`rb-`/`ed-`/`assistant-`），无 CSS 变量，`#2563eb` 硬编码十几次，三种顶栏各写一遍。
- API 不统一：仅 `reimbursementApi.ts` 有 axios 实例；`App.tsx`、`useExpertChat` 裸 axios/fetch，`baseURL` 重复 3 处。
- `useExpertChat` **丢弃 `event:` 类型**，只拼 `data.content`，无法多渲染。

## 2. 路由方案

引入 **react-router-dom v6**，路由即"当前专题 + 会话"：

```
/                              → 智能助手（首页，居中对话）
/topic/docs/:sessionId?        → Docx 审查
/topic/regulation/:sessionId?  → 制度审查
/topic/talent/:sessionId?      → 人才库
/topic/reimbursement/:sessionId? → 报销助手
/sessions                      → 会话列表（可选独立页）
```

- 路由参数 `sessionId` 命中时恢复对应会话上下文（消息 + 工作台现场）。
- `useSessions` 改造：`session.scenario` 成为**路由源**（而非形同虚设），与 URL 双向同步。
- 切换路由 = 卸载旧工作台、挂载新工作台（按需挂载，替代 `display:none` 全量常驻，降低 DOM 负担）。

## 3. 统一入口与"对话移到右侧"

### 3.1 应用外壳（Shell）

```
┌──────────────────────────────────────────────────────────────┐
│ ┌──────────┬───────────────────────────────────────────────┐ │
│ │ Sidebar   │  <Outlet/>  （路由内容）                          │ │
│ │ ─────────│                                                │ │
│ │ 智能助手  │   /  → <HomeChat/>   居中对话（首页态）            │ │
│ │ ─专题────│   /topic/x → <TopicLayout> 左工作台│右对话        │ │
│ │  Docx审查 │                                                │ │
│ │  制度审查 │                                                │ │
│ │  人才库   │                                                │ │
│ │  报销助手 │                                                │ │
│ │ ─会话────│                                                │ │
│ │  会话列表 │                                                │ │
│ └──────────┴───────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────────┘
```

`Sidebar` 改造（`Sidebar.tsx` 现仅在 assistant/docs 显示会话列表）：
- 顶部固定**导航区**（始终可见）：智能助手 + 4 个专题入口，点击 = 路由跳转。解决"回不去"。
- 下方**会话列表**：所有专题会话统一列出，带 scenario 图标 + 状态文案（复用现有 `getStatusLabel`）。

### 3.2 两种布局态

**首页态（HomeChat）**：
```
┌─────────────────────────────────────┐
│                                       │
│         欢迎语 / 快捷入口              │
│                                       │
│      ┌─────────────────────┐         │
│      │   统一对话框（居中）   │         │  max-width 820px
│      └─────────────────────┘         │
│                                       │
└─────────────────────────────────────┘
```

**专题态（TopicLayout）**：
```
┌────────────────────────────┬──────────────────────┐
│                            │  右侧对话栏            │
│   左主区：专题工作台          │  （常驻，可拖拽宽）     │
│   （Docx/制度/人才/报销）     │  历史消息 + 多渲染      │
│                            │  输入框（带附件）        │
│   ↔ 可拖拽分隔条             │                      │
└────────────────────────────┴──────────────────────┘
```

### 3.3 丝滑过渡（核心交互）

从"居中对话"到"左工作台│右对话栏"，要求**视觉连续 + 上下文不丢**：

- **共享同一对话组件** `<ChatPanel>`：首页态与专题态都用它，仅外层布局不同。消息列表、输入框、附件、流式逻辑完全复用 → 对话上下文天然连续。
- **布局动画**：外层容器用 CSS Grid/Flex + `transition` 控制：
  - 首页态：`grid-template-columns: 1fr`，对话框 `justify-self: center, max-width: 820px`。
  - 专题态：`grid-template-columns: 1fr 420px`，左挂工作台、右对话栏。
  - 切换时对 `grid-template-columns`、对话框 `max-width`、`transform` 加 `transition: .35s cubic-bezier(...)`，实现"对话框从居中滑到右侧 + 工作台从透明/位移淡入"。
- **进入工作台动画**：左主区工作台用 `opacity` + `translateY(8px)` 淡入上移，避免突兀。
- **方向反转（返回）**：点 Sidebar"智能助手"或工作台"返回"，反向动画回到居中。
- **不依赖重量级动画库**：CSS transition 足矣；若需编排可加 `framer-motion`（可选，二期）。

**复用现成范式**：`ExpertDBWorkspace.tsx:25-141` 已有可拖拽分隔条（`startResizing`/`rightPaneWidth`）。抽成公共组件 `<SplitPane left right min max storageKey/>`，所有专题复用。

### 3.4 工作台 ↔ 对话双向联动

进入专题后，右侧对话与左侧工作台共享同一 `session` 上下文：
- 工作台状态变更（如报销字段确认、制度分析完成）→ 通过 session 写回，对话可引用。
- 对话中的指令（"把住宿费改成 480"）→ Agent 调用专题工具修改工作台状态 → 工作台 UI 同步刷新。
- 实现：专题工作台接收 `sessionApi`（读写 session 现场的能力），ChatPanel 通过 Agent 工具回写。

## 4. 设计系统（Token 化 + 组件收敛）

### 4.1 设计 Token（`app/theme.css`）

```css
:root {
  /* 主色 */
  --color-primary: #2563eb;
  --color-primary-hover: #1d4ed8;
  --color-primary-soft: #dbeafe;
  /* 语义色 */
  --color-success: #16a34a; --color-warning: #d97706;
  --color-danger: #dc2626;  --color-info: #0891b2;
  /* 中性（slate 灰阶，替代散落的 #1e293b/#e2e8f0/...） */
  --color-bg: #f8fafc; --color-surface: #ffffff;
  --color-border: #e2e8f0; --color-text: #1e293b;
  --color-text-muted: #64748b;
  --color-sidebar-bg: #1e293b; --color-sidebar-text: #e2e8f0;
  /* 间距 scale（替代 6/8/10/12/14/16 混用） */
  --space-1: 4px; --space-2: 8px; --space-3: 12px;
  --space-4: 16px; --space-5: 24px; --space-6: 32px;
  /* 圆角 scale */
  --radius-sm: 6px; --radius-md: 10px; --radius-lg: 14px;
  /* 字体 */
  --font-sans: 'Inter', system-ui, -apple-system, 'Segoe UI', sans-serif;
  --font-mono: 'JetBrains Mono', ui-monospace, monospace;
  /* 阴影 */
  --shadow-sm: 0 1px 2px rgba(15,23,42,.06);
  --shadow-md: 0 4px 12px rgba(15,23,42,.08);
  /* 动效 */
  --ease-smooth: cubic-bezier(.4,0,.2,1);
}
```

迁移：把 `App.css`/`assistant.css`/`expert.css`/`reimbursement.css` 中的硬编码色值逐处替换为变量。`rw-`/`rb-`/`ed-`/`assistant-` 前缀**保留为业务样式**，但颜色/间距/圆角统一走 token。

### 4.2 公共组件（`components/shell/` 与 `components/ui/`）

| 组件 | 替代现状 | 说明 |
|---|---|---|
| `<Shell>` + `<Sidebar>` + `<TopBar>` | 三套顶栏 `.rw-topbar`/`.rb-topbar`/`.ed-topbar` | 统一外壳，TopBar 接收 `title`/`actions` |
| `<SplitPane>` | `.rw-divider`/`.ed-divider` 各写一遍 | 可拖拽分栏，持久化宽度 |
| `<ChatPanel>` | Assistant + ExpertAIPanel 两套 | 统一对话（见 §5） |
| `<Uploader>` | 各专题自写上传 | 拖拽/多文件/类型校验/进度 |
| `<Card>` `<Button>` `<Tag>` `<Empty>` `<Skeleton>` | 散落实现 | 基础 UI 原子 |
| `<RenderHost>` | 无 | 多渲染容器（见 §6） |

移除 `App.css:334` 的全局裸 `button` 选择器（污染源），改为具名 class。

## 5. 统一对话组件 `<ChatPanel>`

合并 Assistant 与 Expert 两套对话。**一个组件，多种场景**。

```
ChatPanel
├── MessageList
│   └── Message（user / assistant）
│       └── RenderHost  ← 按 content blocks 的 type 选渲染器
├── Composer
│   ├── textarea（Enter 发送，Shift+Enter 换行）
│   ├── 附件区（Uploader：图片/PDF/Excel/docx）
│   └── 发送 / 停止（流式中可中断）
└── （可选）QuickActions（首页态显示快捷入口）
```

### 5.1 统一消息类型（`types/chat.ts`）

```ts
type Role = 'user' | 'assistant' | 'system';

interface ChatMessage {
  id: string;
  role: Role;
  scenario?: ScenarioId;          // 该消息所属专题
  blocks: ContentBlock[];          // 一条消息可含多种渲染块
  createdAt: number;
  // 流式状态
  streaming?: boolean;
}

// 多渲染块（驱动 RenderHost）
type ContentBlock =
  | { type: 'text'; text: string }
  | { type: 'markdown'; md: string }
  | { type: 'thought'; text: string }                      // 思维链（可折叠）
  | { type: 'tool_call'; tool: string; args: any; status: 'running'|'ok'|'error' }
  | { type: 'tool_result'; tool: string; summary: string; detail?: any }
  | { type: 'review_issue'; issue: ReviewIssue }           // 审查意见卡片
  | { type: 'table'; columns: string[]; rows: any[][] }    // 表格
  | { type: 'chart'; spec: MermaidSpec | RechartsSpec }    // 图表
  | { type: 'doc_ref'; docId: string; anchor: string; quote: string }   // 文档片段引用
  | { type: 'kb_citation'; source: string; snippet: string; score: number } // 知识库引用
  | { type: 'file'; name: string; url: string; size: number };           // 文件下载
```

> 这套统一类型替代现有 `AssistantMessage`（`types/assistant.ts`）与 `ChatMessage`（`types/expert.ts`）。

### 5.2 统一对话 hook `useChat`

合并 `useExpertChat`（SSE）与 Assistant 的发送逻辑：

```ts
const { messages, send, stop, streaming } = useChat({
  sessionId,
  scenario,            // 当前专题，决定注入的工具/Prompt/KB
  onRoute?: (r) => ..., // 自动路由回调（见 §7）
});
```

- 统一走 `app/http.ts` 的 SSE 客户端（fetch + ReadableStream，封装到 `app/sse.ts`）。
- **按 `event` 类型分发**到 `blocks`：`thought`→thought 块、`tool_call`→tool_call 块、`text` delta→追加 text/markdown 块、`item{type}`→对应块、`kb_citation`→引用块、`done`→结束流式。彻底替代"只拼 content、丢弃 event"的现状。

## 6. 多渲染器（RendererRegistry）

> 对应需求 8「支持多种 AI 输出渲染」。后端事件协议见 [04 后端 §统一 SSE 事件协议](./04_backend_design.md)。

### 6.1 渲染器注册表

```ts
// components/chat/renderers/index.ts
const REGISTRY: Record<ContentBlock['type'], React.FC<Props>> = {
  text:        TextRenderer,
  markdown:    MarkdownRenderer,    // 复用现有 react-markdown + remark-gfm
  thought:     ThoughtRenderer,     // 可折叠思维链（点开看推理）
  tool_call:   ToolCallRenderer,    // 工具名 + 参数摘要 + 运行/成功/失败态
  tool_result: ToolResultRenderer,  // 结果摘要（点开看明细 JSON/表格）
  review_issue:ReviewIssueRenderer, // 严重度色条 + 引用段落 + 建议（复用 ReviewWorkspace 卡片）
  table:       TableRenderer,       // 复用简单表格 + 可导出
  chart:       ChartRenderer,       // mermaid（已有依赖）/ recharts（已有依赖）
  doc_ref:     DocRefRenderer,      // 点击跳转左侧原文锚点 + 高亮（复用 ReviewWorkspace 定位逻辑）
  kb_citation: CitationRenderer,    // 来源 + 片段 + 相关度，点击展开/定位
  file:        FileRenderer,        // 下载卡片（docx/excel/zip）
};
```

`RenderHost` 遍历 `message.blocks`，按 `type` 取渲染器渲染。新增渲染块 = 注册一个渲染器，不改对话主流程。

### 6.2 与现有资产的复用

- `review_issue` 渲染器直接复用 `ReviewWorkspace.tsx` 的审查卡片样式与定位逻辑（`scrollToParagraph`）。
- `chart` 用已装的 `mermaid` 与 `recharts`。
- `markdown` 用已装的 `react-markdown` + `remark-gfm` + `react-syntax-highlighter`。
- `doc_ref` 复用段落 ID 锚点（`document_parser` 产出的 `p_N`）。

## 7. 自动路由（前端侧）

```
首页 HomeChat：
  用户输入 → useChat.send(msg)
    └─ 先调 POST /api/agent/route {message}
         返回 {scenario, sub, confidence, entry_action}
    ├─ scenario === 'assistant'（或低置信度）→ 留在首页直接对话
    └─ 否则 → 触发"进入专题"：
         ① 路由跳转 /topic/<scenario>（带新 sessionId）
         ② 布局动画切到 左工作台│右对话
         ③ 把首条消息 + entry_action 透传给 TopicLayout/工作台
         ④ ChatPanel 以该 scenario 上下文继续对话
```

- `useRoute` hook 封装路由调用与"是否进入专题"的决策（置信度阈值可配）。
- 进入专题后，工作台根据 `entry_action` 自动推进（如报销 `ask_upload_materials` → 展开上传区；制度审查 → 展开上传 + 自动开始分析）。

## 8. API 层统一（`app/http.ts`）

消除 `reimbursementApi.ts:20`、`App.tsx:55`、`useExpertChat.ts:4` 三处 `baseURL` 重复：

```ts
// app/http.ts
const http = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || `http://${location.hostname}:8000`,
  timeout: 60000,
});
http.interceptors.response.use(r => r.data?.data ?? r.data, ...);  // 统一解包 {code,message,data}
export { http };

// app/sse.ts —— 统一 SSE 客户端（fetch + ReadableStream + AbortController）
export async function* sse<T>(url, body, signal): AsyncIterable<SSEEvent<T>> { ... }
```

- 所有 `api/*.ts` 都基于 `http`；SSE 走 `sse()`。
- 现有 `reimbursementApi.ts` 的封装方式作为基准推广到所有模块。

## 9. 前端改造清单（落地优先级）

1. `app/theme.css` + token 替换（低风险、全局收益）。
2. `app/http.ts` + `app/sse.ts` 统一客户端。
3. `<Shell>`/`<Sidebar>` 导航 + react-router 路由。
4. `<ChatPanel>` + `useChat` 统一对话（合并两套）。
5. `<SplitPane>` 抽公共 + `<TopicLayout>` 布局态 + 丝滑过渡。
6. `RendererRegistry` 多渲染器（先做 text/markdown/thought/tool_call，再逐步加 review_issue/table/chart/citation/file）。
7. 各专题工作台迁入 `TopicLayout` 左主区（详见 [07 专题工作台](./07_topic_workspaces.md)）。

---

> 上一篇：[02 总体架构](./02_overall_architecture.md)　|　下一篇：[04 后端框架设计](./04_backend_design.md)
