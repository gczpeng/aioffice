# 10 · 前端设计方案报告（现状审计 + 重构方案 + Figma 实施指引）

> AIOffice 统一智能办公平台　|　v1.0　|　2026-06-18
> 目的：系统审计当前前端样式与交互，提出统一设计系统与交互架构，作为前端重构与 **Figma 建库**的依据。

---

## 0. 执行摘要

当前前端是"能跑、但不统一"的状态：**功能分散在 5 个彼此独立的样式命名空间**（`rb-`/`ed-`/`pa-`/`rw-`/`assistant-`），**无任何设计 token**（`#2563eb` 主色硬编码 76 次），字号/圆角/阴影取值散乱；**交互层面存在多套并行的范式**——两套对话组件、四种"工作台-对话"关系、两套 SSE 消费逻辑、报销识别进度甚至是前端假模拟。

本报告给出三件事：
1. **现状审计**（基于真实 CSS 数据与代码行级证据）；
2. **设计系统提案**（颜色/字体/间距/圆角/阴影/动效 token + 统一组件库 + 统一布局与交互架构）；
3. **Figma 实施指引**（Variables/Components 结构，可直接建库）。

**视觉方向：Material Design 3（紧凑 · 小圆角 · 高密度 · 丝滑）**——以 Material 的 elevation/state-layer/motion 体系为基底，圆角整体收紧（默认控件 4px、卡片 6px），采用 compact 密度提升单屏信息量，所有过渡走 Material emphasized 曲线 + 容器变换（只用 transform/opacity，不重排）。

核心结论：**问题不在"不好看"，而在"不统一"**——同一应用内有 5 套视觉语言和 4 套工作台范式，用户认知负担大、维护成本高。重构的第一优先级是建立 token + 统一外壳与对话组件，而非重画视觉。

---

## 1. 现状审计

### 1.1 技术栈与文件结构

- React 18 + Vite + TypeScript；axios/fetch；lucide-react 图标；react-markdown + remark-gfm + react-syntax-highlighter + mermaid + recharts + react-force-graph-2d。
- **未安装 react-router-dom，全应用无 URL 路由**；状态用 `useState` + `localStorage`，无 Redux/Zustand。
- CSS：6 个文件，共 ~2377 行。

| 文件 | 行数 | 命名空间 | 服务模块 |
|---|---|---|---|
| `App.css` | 954 | `sidebar_` `rw-` `doc-` `chat-` `mode-` | 应用外壳 + 文档审查 |
| `styles/expert.css` | 730 | `ed-` | 人才库 |
| `styles/reimbursement.css` | 282 | `rb-` | 报销 |
| `styles/assistant.css` | 205 | `assistant-` | 助手首页 |
| `styles/policy-atlas.css` | 202 | `pa-` | 制度全景 |
| `index.css` | 4 | — | 全局 reset |

> **5 套业务前缀并存**：`rb-`(117) `ed-`(109) `pa-`(100) `rw-`(66) `assistant-`(37)。每套各自定义按钮、卡片、顶栏、输入框，互不复用。

### 1.2 设计 token 现状（真实数据）

**结论：零 token，全部硬编码。**

**颜色**（全仓 CSS 共 471 处 hex，Top 取值）：
| hex | 次数 | 语义（推断） |
|---|---|---|
| `#2563eb` | 76 | 主色（按钮/active/链接/用户气泡） |
| `#e2e8f0` | 46 | 边框 |
| `#fff` | 37 | 表面 |
| `#94a3b8` | 24 | 占位/禁用 |
| `#64748b` | 21 | 次要文字 |
| `#1e293b` | 21 | 深色背景/标题文字 |
| `#f8fafc` | 19 | 应用背景 |
| `#475569` | 19 | 正文文字 |
| `#f1f5f9` | 16 | 次级背景 |
| `#eff6ff`/`#dbeafe` | 15/5 | 主色浅底 |
| `#334155` | 11 | 侧栏分隔/深按钮 |

→ 实际是一套 **slate 灰阶 + blue-600 主色** 的隐性体系，但**没有变量化**，改主色要改 76 处。状态色零散（成功 `#16a34a`/`#15803d`、警告 `#d97706`/`#b45309`/`#f59e0`、危险 `#dc2626`/`#ef4444`/`#b91c1c`），同一语义多色并存。

**字体**：仅 1 处真实声明 `font-family: Inter, system-ui, Avenir, ...`（`App.css:7`，挂在 `#root`），其余靠 `inherit`。**无字号体系**：

| 取值 | 13px | 12px | 11px | 14px | 16px | 15px | 10px | 44/28/24/20px |
|---|---|---|---|---|---|---|---|---|
| 次数 | 41 | 28 | 28 | 20 | 7 | 4 | 3 | 各 1 |

→ 11–16px 六档散用 + 几个孤立大字号（健康度 44px 等），无 type scale，无行高规范。

**圆角**（11 种取值）：`8px`(29) `6px`(17) `10px`(13) `4px`(12) `12px`(9) `50%`(7) `16px`(3) `14px`(2) `5px`/`3px`/`2px`/`1px`(各1)。→ 无 scale。

**阴影**（14+ 种）：`0 1px 3px rgba(0,0,0,.08)`、`0 1px 2px rgba(15,23,42,.04)`、`0 4px 12px rgba(0,0,0,.1)`… rgba 写法、颜色、模糊半径全不一致。→ 无 elevation 体系。

**动效**：仅 `transition: width .2s`（侧栏折叠）、`background .15s`（hover）。模式切换、卡片入场、流式光标等**无统一动效**。

### 1.3 交互模式审计（行级证据）

| 维度 | 现状 | 证据 | 问题 |
|---|---|---|---|
| **路由** | 无 URL 路由，`useState<AppMode>` 切换，5 个工作台 `display:none` 常驻 | `App.tsx:31,209-250` | 刷新丢模式、不可分享、无前进后退 |
| **对话系统** | **两套并存**：助手=非流式纯文本气泡；专家库=流式 Markdown | `AssistantMessageList.tsx:20` vs `ExpertAIPanel.tsx`+`useExpertChat.ts:78` | 输入框/发送键/中断/附件/渲染全不同 |
| **工作台-对话关系** | **四种范式**：报销=对话在上工作台在下纵向堆叠；专家=左右分栏常驻；文档审查=无对话仅流式结果双栏；制度全景=AI 抽屉按需弹出 | `App.tsx:216-250`、`ExpertDBWorkspace.tsx:133`、`ReviewWorkspace.tsx:340`、`PolicyAtlasPage.tsx:105` | 无统一布局范式 |
| **SSE 消费** | **两套逻辑**：专家库**丢弃 event 类型**只拼 `data.content`；文档审查**精细区分** thought/item/done | `useExpertChat.ts:87-89` vs `ReviewWorkspace.tsx:183-228` | 多渲染能力严重不对齐 |
| **可拖拽分栏** | 同一套逻辑**重复实现两次** | `ExpertDBWorkspace.tsx:29-56` ≈ `ReviewWorkspace.tsx:55-82` | 未抽公共 hook/组件 |
| **上传** | docs=单文件+真实进度条；报销=多文件+无进度条，且上传即自动识别 | `App.tsx:113-156`、`MaterialUploadPanel.tsx` | 反馈不统一 |
| **报销识别进度** | **前端假模拟**（4 步每 450ms 点亮，与真实 OCR/LLM 耗时无关） | `RecognitionProgressPanel.tsx:7-14` | "进度满了却卡住"的确定性隐患 |
| **返回路径** | 四专题三种语义（回助手 / 回 docs 内部上传页 / 关闭嵌入卡） | `App.tsx:172,176,236,241` | 认知不一致 |
| **错误反馈** | 四种风格：红框 / 整页(+`reload()`) / 原生 `alert` / 对话文案 | `ReimbursementWorkspace.tsx:309`、`ReviewWorkspace.tsx:299`、`App.tsx:150`、`App.tsx:101` | 不统一 |
| **会话持久化** | `localStorage` 全量序列化，最多 20 条；专家库/制度全景状态**不进 session**，切走/刷新即丢 | `useSessions.ts:7-33,79-81` | 不可恢复、不可同步 |
| **可访问性** | **0 个 aria**；nav/tab/会话项全是 `<div onClick>` 不可 Tab/回车；双栏 divider 纯鼠标；流式无 `aria-live` | 全项目 `grep aria-` = 0 | 屏幕阅读器/键盘不可用 |
| **响应式** | 仅制度全景 3 条媒体查询；其余固定像素双栏（`rightPaneWidth=450`）窄屏挤垮 | `policy-atlas.css:62,130,140` | 无移动端适配 |

---

## 2. 问题诊断（按优先级）

| 优先级 | 问题 | 影响 |
|---|---|---|
| **P0** | 无设计 token，5 套命名空间并行 | 改主题/维护成本极高，视觉不统一 |
| **P0** | 两套对话系统 + 四种工作台-对话关系 | 用户体验割裂，认知负担大 |
| **P0** | 无统一应用外壳与"对话移到右侧"范式 | 进入专题后交互无连续性 |
| **P1** | SSE 两套消费逻辑，多渲染能力不对齐 | Agent 输出（思维链/工具卡/引用）无法全场景呈现 |
| **P1** | 报销识别进度前端假模拟 | 体验断裂隐患 |
| **P1** | 可拖拽分栏/上传/反馈组件重复实现 | 代码冗余、行为不一致 |
| **P2** | 无 URL 路由、会话无服务端持久化 | 不可分享/恢复 |
| **P2** | 可访问性基本缺失 | 合规与可用性风险（国企场景尤甚） |
| **P2** | 响应式几乎缺失 | 窄屏/移动端不可用 |

---

## 3. 设计目标与原则

1. **统一优先于美观**：先收敛 token 与组件，再谈视觉升级。
2. **一套对话、一种外壳**：全应用共享统一对话组件与"左工作台 + 右对话"外壳。
3. **数据驱动的设计语言**：B 端工具属性——克制配色、清晰层级，不追求炫技。
4. **可访问性内建**：键盘可达、aria、live-region 作为组件默认行为。
5. **Figma 与代码同源**：token 命名在 Figma Variables 与 CSS 变量间一一对应。

### 3.1 视觉方向：Material Design（紧凑、克制、丝滑）

采用 **Material Design 3** 的设计语言作为视觉基底，并结合本产品 B 端工具属性做三项收紧：

| 要求 | 落地策略 |
|---|---|
| **Material 风格** | 引入 Material 的 **elevation 体系**（阴影 + tonal elevation 表面着色）、**state layer 状态层**（hover/focus/pressed 用半透明覆盖层而非边框变色）、**shape 体系**、**emphasized 动效曲线**与 **container transform 容器变换** |
| **圆角更小** | Shape 体系整体收紧——默认控件 4px、卡片 6px、面板 8px（较通用 Material 更锐利，契合数据型工具） |
| **内容密度更大** | 采用 Material **compact 密度**：控件高度 32–36px、列表行 32–36px、表格行 28–32px、默认内边距收紧；信息密度优先于留白 |
| **动效丝滑** | 全部过渡走 Material **emphasized** 缓动曲线；只动画化 `transform`/`opacity`（GPU 加速，不触发布局重排）；关键场景用 **container transform / shared axis / fade through**；遵循 `prefers-reduced-motion` |

**Material 三要素在本产品的体现：**
- **State layer（状态层）**：所有可交互表面（按钮、列表项、tab、nav 项）的 hover/focus/pressed 一律用 `on-surface` 半透明覆盖层（8%/10%/10%），取代"hover 换底色/加边框"的散乱做法——这是 Material 最有辨识度的交互反馈。
- **Tonal elevation（色调海拔）**：抬升的表面除了阴影，还叠加一层 `primary` 的淡色调（surface tint），让层级关系在浅色背景上也清晰可辨。
- **Container transform（容器变换）**：进入专题时"对话框 → 右侧对话栏"用容器变换（同一元素位移+缩放+形变），而非生硬显隐——这是丝滑感的核心来源（详见 §6.2）。

---

## 4. 设计系统提案

### 4.1 颜色系统

**两层结构：Primitive（原始色板）→ Semantic（语义 token）。**

Primitive（基于现有隐性 slate + blue 体系，正式化）：
```
brand:    blue-50 #eff6ff / 100 #dbeafe / 600 #2563eb / 700 #1d4ed8
slate:    50 #f8fafc / 100 #f1f5f9 / 200 #e2e8f0 / 300 #cbd5e1 / 400 #94a3b8
          500 #64748b / 600 #475569 / 700 #334155 / 800 #1e293b / 900 #0f172a
status:   success 50#f0fdf4/600#16a34a/700#15803d
          warning 50#fffbeb/500#f59e0b/600#d97706/700#b45309
          danger  50#fef2f2/500#ef4444/600#dc2626/700#b91c1c
          info    50#ecfeff/600#0891b2/700#0e7490
```

Semantic（Figma Variables / CSS vars 一一对应）：
```css
/* 文字 */
--color-text-primary:   #1e293b;   /* 标题/正文 */
--color-text-secondary: #475569;
--color-text-muted:     #64748b;   /* 次要/标签 */
--color-text-disabled:  #94a3b8;
--color-text-inverse:   #f8fafc;   /* 深底上的浅字 */
/* 背景 */
--color-bg-app:     #f8fafc;       /* 应用底 */
--color-bg-surface: #ffffff;       /* 卡片/面板 */
--color-bg-subtle:  #f1f5f9;       /* 次级/hover */
--color-bg-inverse: #1e293b;       /* 侧栏深底 */
/* 边框/分隔 */
--color-border:        #e2e8f0;
--color-border-strong: #cbd5e1;
--color-divider-dark:  #334155;    /* 深底分隔 */
/* 主色 */
--color-primary:       #2563eb;
--color-primary-hover: #1d4ed8;
--color-primary-soft:  #eff6ff;
--color-primary-ring:  rgba(37,99,235,.35);
/* 状态（前景/底） */
--color-success / --color-success-bg
--color-warning / --color-warning-bg
--color-danger  / --color-danger-bg
--color-info    / --color-info-bg
```

> 改主色 = 改 `--color-primary` 一处 + Figma 一个 Variable 别名。状态色统一为单一值（消除同语义多色）。

### 4.2 字体系统（Type Scale）

```css
--font-sans: 'Inter', system-ui, -apple-system, 'Segoe UI', sans-serif;
--font-mono: 'JetJetBrains Mono', ui-monospace, monospace;

/* 字号 / 行高 / 字重 token */
--fs-caption:  11px / 1.45 / 400;   /* 辅助、时间戳、代号 */
--fs-xs:       12px / 1.5  / 400;   /* 标签、元信息 */
--fs-body:     13px / 1.6  / 400;   /* 正文（当前主流，保留）*/
--fs-body-md:  14px / 1.6  / 500;   /* 强调正文、按钮 */
--fs-lg:       16px / 1.5  / 600;   /* 区块标题 */
--fs-xl:       20px / 1.4  / 600;   /* 页内标题 */
--fs-2xl:      24px / 1.3  / 700;   /* 工作台标题 */
--fs-3xl:      28px / 1.2  / 700;
--fs-display:  44px / 1.1  / 800;   /* 健康度等大数字 */
```

> 现状 11/12/13/14/15/16 六档 → 收敛为 caption/xs/body/body-md/lg 五档正文 + 三档标题 + display。消除孤立的 15px。

### 4.3 间距系统（4px 基准 · compact 密度）

```css
--space-0:0  --space-1:4px  --space-2:8px  --space-3:12px
--space-4:16px  --space-5:20px  --space-6:24px  --space-8:32px
--space-10:40px  --space-12:48px  --space-16:64px
```

**密度尺寸 token（Material compact）**——内容密度大的关键：
```css
--control-h-sm:28px;  --control-h-md:32px;  --control-h-lg:36px;  /* 控件高度 */
--row-h-sm:32px;      --row-h-md:36px;      /* 列表/表格行高 */
--btn-pad-y:6px;      --btn-pad-x:12px;     /* 按钮内边距（原 8/16 收紧）*/
--input-pad-y:6px;    --input-pad-x:10px;
--card-pad:12px;      /* 卡片内边距（原 16 收紧）*/
--gap-inline:8px;     --gap-stack:12px;     /* 行内/纵向间距 */
```

> 现状 6/8/10/12/14/16px 混用 → 收敛到 4 的倍数。默认采用 compact 密度：控件 32px、行 36px、卡片内边距 12px，单屏可承载更多信息（契合数据型工作台）。

### 4.4 圆角系统（小圆角 · Material shape 收紧）

```css
--radius-none:0;  --radius-xs:2px;  --radius-sm:4px;  --radius-md:6px;
--radius-lg:8px;  --radius-xl:12px;  --radius-full:9999px;
```

**用法映射**：
| token | 值 | 用于 |
|---|---|---|
| `--radius-xs` | 2px | tag/chip/徽标 |
| `--radius-sm` | 4px | **按钮、输入框、下拉项**（默认控件） |
| `--radius-md` | 6px | **卡片、单元格、消息气泡** |
| `--radius-lg` | 8px | 面板、抽屉、弹窗 |
| `--radius-xl` | 12px | 大型容器（仅必要时） |
| `--radius-full` | 9999px | FAB、圆形头像、胶囊开关 |

> 现状 11 种（默认 8px）→ 收敛为 6 档 + full，**整体下调一档**：默认控件 8→**4px**、卡片 8→**6px**。更锐利、更"工具感"，契合高密度信息展示。

### 4.5 海拔/层级（Material Elevation + 状态层）

**Elevation 等级（Material 5 级，统一 `rgba(15,23,42,*)`）**：
```css
--elevation-0: none;                                         /* 同一表面，靠分隔线区分 */
--elevation-1: 0 1px 2px rgba(15,23,42,.10), 0 1px 3px rgba(15,23,42,.08);   /* 悬浮/hover/粘性 */
--elevation-2: 0 2px 6px rgba(15,23,42,.10);                /* 卡片、raised 按钮 */
--elevation-3: 0 6px 16px rgba(15,23,42,.12);               /* 下拉、抽屉、导航抽屉 */
--elevation-4: 0 12px 28px rgba(15,23,42,.14);              /* 弹窗、FAB */
--ring-focus: 0 0 0 3px var(--color-primary-ring);          /* 聚焦环（a11y）*/
```

**Tonal elevation（色调海拔）**——浅色背景下，抬升的表面叠加一层 `primary` 淡色，强化层级：
```css
--surface-tint-1: color-mix(in srgb, var(--color-primary) 5%, var(--color-bg-surface));   /* elevation1 */
--surface-tint-2: color-mix(in srgb, var(--color-primary) 8%, var(--color-bg-surface));   /* elevation2+ */
```

**State layer（状态层，Material 标志性反馈）**——交互态用半透明覆盖层，不用边框变色：
```css
--state-layer-hover:   color-mix(in srgb, var(--_on-color) 8%, transparent);
--state-layer-focus:   color-mix(in srgb, var(--_on-color) 10%, transparent);
--state-layer-pressed: color-mix(in srgb, var(--_on-color) 10%, transparent);
/* 用法：button:hover::before / list-item:hover 用 background 叠加 state-layer-hover */
```

> 现状 14+ 种阴影写法 → 收敛为 5 级 elevation + tonal tint + state layer。交互反馈从"换底色/加边框"统一为 Material 状态层覆盖。

### 4.6 动效系统（Material Motion · 丝滑）

**缓动曲线（Material emphasized）**：
```css
--ease-standard:           cubic-bezier(.2, 0, 0, 1);          /* 常规 */
--ease-standard-decel:     cubic-bezier(0, 0, 0, 1);           /* 进入：减速 */
--ease-standard-accel:     cubic-bezier(.3, 0, 1, 1);          /* 离开：加速 */
--ease-emphasized:         cubic-bezier(.2, 0, 0, 1);          /* 强调 */
--ease-emphasized-decel:   cubic-bezier(.05, .7, .1, 1);       /* 进入（容器变换/展开）*/
--ease-emphasized-accel:   cubic-bezier(.3, 0, .8, .15);       /* 离开（容器变换/收起）*/
```

**时长（Material duration tokens）**：
```css
--dur-short-2:150ms; --dur-short-3:200ms;       /* 状态层、hover、小元素 */
--dur-medium-2:300ms; --dur-medium-3:350ms;     /* 容器变换、抽屉、布局过渡 */
--dur-long:450ms;                               /* 大范围形变 */
```

**Material 过渡模式（丝滑的核心）**：
| 模式 | 用途 | 实现 |
|---|---|---|
| **Container transform 容器变换** | 对话框→右侧对话栏、卡片展开为详情 | 同一元素位移+缩放+形变，`emphasized-decel` 进入 / `emphasized-accel` 离开，`--dur-medium-3` |
| **Shared axis 共享轴** | 工作台 Tab 切换、路由切换 | 旧内容沿轴滑出 + 新内容滑入（x 轴），`--dur-medium-2` |
| **Fade through 淡出穿过** | 首页↔专题顶层切换 | 先 fade out+缩放 0.92，再 fade in，`--dur-medium-3` |
| **State layer 交叉** | hover/focus/pressed | `--dur-short-2`，覆盖层 opacity |

**丝滑硬性规则（避免卡顿）**：
1. **只动画 `transform` 和 `opacity`**——它们走 GPU 合成层，不触发布局重排；**禁止动画 `width/height/top/left/padding/margin`**。
2. 容器变换/分栏过渡用 **FLIP 技术**（First-Last-Invert-Play）或预先定位 + `transform: translate/scale`，而非直接过渡 `grid-template-columns`（后者会逐帧重排，不丝滑）。
3. 需要时加 `will-change: transform` 提示合成，过渡结束移除。
4. 流式光标、骨架闪烁用 `transform/opacity` 脉冲；审查卡片入场 `translateY(8px)+opacity0→1`，`--dur-short-3 --ease-emphasized-decel`。
5. **尊重无障碍**：`@media (prefers-reduced-motion: reduce)` 时降级为瞬时切换（duration:0）。

> 现状仅 `.2s`/`.15s` 两档 → 收敛为 Material 时长曲线体系 + 三种过渡模式 + 丝滑规则。"对话移到右侧"改为**容器变换**（§6.2），是丝滑感的关键。

### 4.7 图标系统

统一用 `lucide-react`（已装）。规范：默认 `size={16}`、`strokeWidth={1.75}`、颜色走 `currentColor` + 文字 token。禁用混入 emoji 或自定义 svg。

---

## 5. 组件库提案（统一）

替换 5 套前缀为**一套公共组件 + 领域组件**。

**Material 组件规范（统一约束）**：
- **状态层**：所有可交互组件（Button/ListItem/Tab/NavItem/MenuItem）的 hover/focus/pressed 统一用 `::before` 状态层覆盖（`--state-layer-*`），而非换底色/加边框。
- **圆角**：默认控件 `--radius-sm`(4px)、卡片 `--radius-md`(6px)，整体偏小。
- **密度**：默认 compact——按钮高 32px、输入 32px、列表/表格行 32–36px、卡片内边距 12px。
- **海拔**：默认 flat（elevation-0 + 分隔线）；悬浮/弹起才用 elevation-1/2；浮层 3/4。
- **水波纹（ripple，可选）**：点击瞬时反馈，从指针位置扩散的半透明圆（press 态），增强 Material 质感；可通过单一 `useRipple` hook 统一接入。

### 5.1 公共组件（`components/ui/`）

| 组件 | 替代现状 | 关键 spec |
|---|---|---|
| `AppShell` | 各页自写外壳 | 左 Sidebar + 中 Main + 右可选 ChatRail |
| `Sidebar` | `Sidebar.tsx` | 导航 + 会话列表，全部 `<button>`/`role`，键盘可达 |
| `TopBar` | `rw-topbar`/`rb-topbar`/`ed-topbar`/`pa-topbar` 四份 | props: title/actions/onBack |
| `SplitPane` | `ed-divider`/`rw-divider` 两份 | 可拖拽 + **键盘 resize**(←/→) + 持久化宽度 |
| `Button` | 各处散落 button | variant: primary/secondary/ghost/danger；size: sm/md |
| `Tag`/`Badge` | 各处 span | variant: neutral/primary/success/warning/danger；`dot` 模式 |
| `Card` | 各卡片 | padding/radius/shadow 走 token |
| `Tabs` | `pa-tabs` 等 | `role=tablist`，键盘左右切换 |
| `Drawer` | `pa-analysis`/`pa-detail` | 右滑，`role=dialog`，Esc 关闭，焦点陷阱 |
| `Modal` | 无统一 | 同上 |
| `Uploader` | docs/报销各写 | 拖拽 + 多文件 + 类型校验 + **真实进度** |
| `EmptyState`/`ErrorState`/`Loading`/`Skeleton` | 四种错误风格等 | 统一图标+文案+动作 |
| `Tooltip` | 无 | hover/focus 触发 |

### 5.2 对话组件（`components/chat/`）—— 统一两套

| 组件 | 职责 |
|---|---|
| `ChatPanel` | 容器，整合 Thread + Composer |
| `ChatThread` | 消息流，`aria-live=polite`，智能滚动，气泡 user/assistant |
| `ChatComposer` | 统一输入框（自适应高度 + Enter 发送 + Shift+Enter 换行 + 附件 + 中断按钮） |
| `MessageBubble` | 头像 + 角色 + 时间 |
| `RenderHost` | 遍历消息 `blocks`，按类型取渲染器 |
| `renderers/*` | Text / Markdown / Thought / ToolCall / ToolResult / ReviewIssue / Table / Chart / DocRef / Citation / File |

> 一套对话取代 Assistant（非流式纯文本）与 ExpertAIPanel（流式 Markdown）。所有对话都支持流式 + 多渲染 + 中断 + 附件。

### 5.3 领域组件（保留，接入 token）

`ReviewIssueCard`、`GraphView`（统一 expert/policy 力导向图）、`MatrixCell`、`MermaidDiagram`、`KanbanCard`、`FieldReviewTable` 等——逻辑保留，样式全改 token。

---

## 6. 布局与交互架构提案

### 6.1 统一应用外壳

```
┌─────────────────────────────────────────────────────────────┐
│ Sidebar(260) │            Main / Outlet                      │
│ ───────────  │  ┌─────────────────────────────────────────┐ │
│ 导航(常驻)    │  │  TopBar(title + actions)                 │ │
│ 智能助手      │  ├──────────────────────────┬──────────────┤ │
│ 制度全景      │  │  工作台主区(flex:1)        │ 右侧对话栏     │ │
│ Docx审查      │  │  （专题内容）              │ (420,可拖拽)  │ │
│ 报销助手      │  │                          │ 常驻/可收起    │ │
│ 人才库        │  │                          │              │ │
│ ───────────  │  │                          │              │ │
│ 会话列表      │  └──────────────────────────┴──────────────┘ │
└─────────────────────────────────────────────────────────────┘
```

- **首页态**（智能助手）：右侧对话栏收起，对话框居中（max-width 820）。
- **专题态**：右侧对话栏展开，左为专题工作台。**对话上下文全程保留**。
- 路由：`/`、`/topic/<scenario>/[:sessionId]`，刷新/分享可恢复。

### 6.2 "对话移到右侧"过渡设计（Material 容器变换 · 核心）

```
首页态                         专题态（进入制度全景）
┌───────────────┐              ┌──────────────┬──────────┐
│   居中对话     │  容器变换     │  工作台主区   │  对话栏   │
│  max-w 820    │  ─350ms──▶  │  flex:1      │  w 420   │
└───────────────┘  emphasized  └──────────────┴──────────┘
```

**用容器变换（container transform）实现丝滑**，而非生硬显隐或逐帧重排：
- **同一 `<ChatPanel>` 实例**在两态间复用 → 消息与流式状态天然连续，不丢上下文。
- 过渡用 **FLIP**：记录首页态位置/尺寸（First）→ 切到专题态 DOM（Last）→ 用 `transform: translate+scale` 反转回首页位（Invert）→ 清除 transform 触发动画到专题位（Play），全程只动 `transform`，GPU 合成、零重排。
- 进入：`--ease-emphasized-decel` `--dur-medium-3`(350ms)；离开：`--ease-emphasized-accel` `--dur-medium-2`(300ms)。
- 工作台主区用 **fade through**：先 `opacity0 + scale(.98)` 再淡入，与对话栏形变错峰 50ms，层次分明。
- 右栏宽度变化用 `transform`（FLIP）而非 `grid-template-columns` 过渡（后者逐帧重排会卡）。
- `prefers-reduced-motion` 时降级为瞬时切换。

### 6.3 统一对话 + SSE 多渲染

- 统一 SSE 事件协议（`meta/thought/text/tool_call/tool_result/item/kb_citation/done/error`，见 [04 后端 §7](./04_backend_design.md)）。
- 单一 SSE 解析器（`app/sse.ts`），所有对话共用；`useChat` 按 `event` 分发到消息 `blocks`。
- 消除专家库"丢弃 event 类型"的问题，全场景支持思维链/工具卡/引用/表格/图表。

### 6.4 统一上传与进度

- `<Uploader>`：拖拽 + 点击 + 多文件 + 类型校验 + 真实 `onUploadProgress`。
- **报销识别进度真实化**：后端 SSE 推送 OCR/抽取真实步骤（替代 `RecognitionProgressPanel` 的 `setTimeout` 假动画）。

### 6.5 统一反馈

- `Loading`/`Skeleton`/`EmptyState`/`ErrorState` 四件套全覆盖；错误统一走 `ErrorState`（含重试动作），**移除原生 `alert` 与 `window.location.reload()`**。

### 6.6 可访问性（内建）

- 所有可交互元素用 `<button>`/`<a>`，`<div onClick>` 全替换。
- `role`/`aria-label`/`aria-live`（消息流）/焦点环 `--ring-focus`。
- `Drawer`/`Modal` 焦点陷阱 + Esc 关闭；`SplitPane`/`Tabs` 键盘操作。

### 6.7 响应式

- 断点：`≥1280` 全三栏；`1024–1279` 右栏可收起为抽屉；`<1024` 侧栏变汉堡 + 工作台/对话上下栈。
- 所有固定像素宽度（`450`/`420`/`260`）改为 `min()/clamp()` 或可收起。

---

## 7. Figma 实施指引

> 本节使设计方案可直接在 Figma 建库。Variables 命名与 §4 的 CSS 变量一一对应。

### 7.1 Variables Collections

| Collection | 模式 | 变量示例 |
|---|---|---|
| `Color/Primitive` | 单模式 | `blue-600=#2563eb`、`slate-200=#e2e8f0`…（原始色板） |
| `Color/Semantic` | Light（可扩 Dark） | `text/primary`、`bg/surface`、`border`、`primary`、`success`…（绑定 Primitive） |
| `Color/StateLayer` | 单模式 | `hover=on-color@8%`、`focus@10%`、`pressed@10%`（Material 状态层） |
| `Space` | 单模式 | `1=4px … 12=48px` |
| `Density` | 单模式 | `control-h=32`、`row-h=36`、`card-pad=12`、`btn-pad=6/12`（compact） |
| `Radius` | 单模式 | `xs=2 / sm=4 / md=6 / lg=8 / xl=12 / full`（**整体偏小**） |
| `Type` | 单模式 | `body=13/1.6/400`、`lg=16/1.5/600`…（字号/行高/字重） |
| `Elevation` | 单模式 | `elevation-1/2/3/4` + `surface-tint-1/2`（Material 海拔 + 色调） |
| `Motion` | 单模式 | `dur-short-2/3`、`medium-2/3`、`long`；`ease-emphasized-decel/accel`（Material 曲线） |

> 语义色用 **Variables 的 alias** 绑定 Primitive，改主题只动 alias。**Material 三要素（StateLayer / Elevation+Tint / Motion）必须建为独立 Collection**，是本次风格的辨识度所在。

### 7.2 Components 结构（Figma 文件页）

```
01 Foundations     色/字/间距/阴影 展示页
02 Components      Button / Tag / Card / Tabs / Drawer / Modal / Uploader
                   Empty/Error/Loading/Skeleton / Tooltip
03 Chat            ChatPanel / Thread / Composer / MessageBubble
                   Renderers: Thought / ToolCall / ReviewIssue / Table / Chart / Citation / File
04 Layout          AppShell / Sidebar / TopBar / SplitPane（含首页态/专题态两种 Variant）
05 Topics          Docx审查 / 制度全景 / 人才库 / 报销 各工作台帧（用 Auto Layout + 组件实例）
```

### 7.3 建库约定

- 全部用 **Auto Layout**，间距/内边距绑 Space 变量，圆角绑 Radius，填充/描边绑 Semantic 色。
- 组件 **Variant properties**：`state=default/hover/active/disabled`、`size=sm/md`、`variant=primary/secondary/ghost`。
- 文本样式绑 Type 变量。
- 命名用 `/` 分组（如 `Button/Primary/Md`），与代码 props 对齐。
- 图标统一 lucide 集，置入 `Components/Icon`。

---

## 8. 各模块视觉重构要点

| 模块 | 现状 | 重构要点 |
|---|---|---|
| **应用外壳** | 无导航/硬切/`display:none` | AppShell + Sidebar 导航 + react-router + 过渡动画 |
| **对话** | 两套割裂 | 统一 ChatPanel，首页居中↔专题右栏 |
| **制度全景** | `pa-` 已较规范 | 接入 token；AI 抽屉改统一 Drawer；矩阵/看板接入统一 Card |
| **人才库** | `ed-` 私有右栏 | 右栏改为统一 ChatPanel；SplitPane 抽公共 |
| **报销** | `rb-` 嵌入纵向 | 改为左工作台+右对话；识别进度真实化；字段表接 token |
| **Docx 审查** | `rw-` 双栏无对话 | 左原文+右意见保留；增右栏统一对话用于追问；SplitPane 公共 |

---

## 9. 落地路线图（建议）

| 阶段 | 内容 | 产出 |
|---|---|---|
| **F0 设计基建** | Figma 建 Foundations + Components + Chat + Layout（本报告为输入） | Figma 设计系统库 |
| **F1 token 化** | 落地 `theme.css` 变量，全仓硬编码替换 | 主题可一处切换 |
| **F2 公共组件** | ui/ + chat/ 组件库（Button/Card/Tabs/Drawer/ChatPanel/SplitPane/Uploader/状态件） | 5 套前缀逐步退役 |
| **F3 统一外壳** | AppShell + Sidebar 导航 + react-router + 右栏过渡 | "对话移到右侧"落地 |
| **F4 SSE 多渲染** | 统一 sse 解析 + RenderHost + 各渲染器 | 全场景思维链/工具卡/引用 |
| **F5 各模块接入** | 四专题工作台迁入新外壳与组件 | 视觉/交互统一 |
| **F6 a11y + 响应式** | aria/键盘/焦点/断点 | 合规与窄屏可用 |

---

## 10. 附录：现状审计原始数据

**颜色 hex Top（共 471 处）**：`#2563eb`×76 `#e2e8f0`×46 `#fff`×37 `#94a3b8`×24 `#64748b`×21 `#1e293b`×21 `#f8fafc`×19 `#e5e7eb`×19 `#475569`×19 `#f1f5f9`×16 `#eff6ff`×15 `#334155`×11…
**字号**：13×41 / 12×28 / 11×28 / 14×20 / 16×7 / 15×4 / 10×3 / 44·28·24·20 各 1
**圆角**：8×29 / 6×17 / 10×13 / 4×12 / 12×9 / 50%×7 / 16×3 / 14×2 / 5·3·2·1 各 1
**类前缀**：rb-117 / ed-109 / pa-100 / rw-66 / assistant-37 / sidebar_26 / doc-11 / file-8 / mammoth-7

---

> 上一篇：[09 制度全景](./09_policy_atlas.md)　|　回到：[README 索引](./README.md)
>
> **下一步**：以本报告为输入在 Figma 建 Foundations + Components 库；或我直接落地 F1 token 化（`theme.css`）作为代码侧第一步。两路可并行。
