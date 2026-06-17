# 09 · 制度全景可视化（Policy Atlas）设计

> AIOffice 统一智能办公平台　|　v1.0　|　2026-06-17
> 独立页面：将公司**全部制度与流程**可视化展示；AI 分析后**主动把结果注入可视化框架**。
> 面向**国企**的制度体系治理，框架设计力求完善。

## 1. 定位与价值

制度全景（Policy Atlas）是一个**独立页面**，区别于"制度审查"（审查单份/比对制度）：

- **制度审查**（专题工作台）：审一份待审制度 / 两份制度交叉比对 / 矛盾检测 —— **主动分析型**。
- **制度全景**（本页）：把公司**全部制度与流程**以图形化方式一览呈现，AI 扫描全库后输出**健康度结论并主动高亮/标注到可视化上** —— **全局态势型**。

国企制度治理痛点：
1. 制度散落各部门、数量大、效力层级不清，"到底有多少制度、谁管、是否过期"无人能一口答。
2. 制度间引用、细化、矛盾关系隐蔽，跨部门口径冲突频发。
3. 制度更新滞后，老化、缺失、重复并存，缺乏全局健康度视图。
4. 制度对应的业务流程（审批/报账/采购/决策）与制度文本脱节，"三重一大"、合规流程难以直观呈现。

本页用**一个可视化工作台**回答上述问题。

## 2. 国企制度体系模型（框架核心）

国企典型制度体系 = **效力层级 × 治理领域 × 生命周期 × 关系 × 流程** 五维。

### 2.1 效力层级（自上而下，4 级）
```
① 公司章程            （最高效力，治理根基）
② 基本管理制度         （各治理领域总纲，董事会/党委会审议）
③ 具体规章制度         （业务操作细则，部门制定）
④ 操作指引/规范        （岗位级 SOP/模板/流程）
```
下位制度不得与上位制度抵触；上位制度变更时下位需同步修订。

### 2.2 治理领域（13 类，可扩展）
`公司治理` · `党的建设` · `人力资源` · `财务资产` · `安全生产` · `合规风控` · `内控审计` · `采购管理` · `投资管理` · `战略规划` · `科技创新` · `信息化` · `行政办公`

### 2.3 生命周期状态
`草稿(draft)` → `生效(effective)` → `修订中(revising)` / `即将到期(expiring)` → `已废止(abolished)`
（含"待发布"等中间态；每制度有 effective_date / expire_date / 版本号）

### 2.4 制度关系（6 类）
| 关系 | 含义 | 可视化 |
|---|---|---|
| `parent` 上下位 | 效力层级隶属 | 树状/图谱实线 |
| `supersede` 替代 | 新版替代旧版 | 图谱箭头 |
| `reference` 引用 | 条款引用他制度 | 图谱虚线 |
| `detail` 细化 | 下位细化上位 | 图谱细线 |
| `conflict` 矛盾 | 口径/标准冲突 | **红色高亮** |
| `synergy` 协同 | 配套协同 | 图谱绿线 |

### 2.5 业务流程
每项重要制度对应 1 个业务流程（审批/决策/报告类），以 **mermaid 流程图**呈现（如"三重一大"决策流程、费用报销审批流程、采购审批流程、安全事故报告流程、合同审批流程、投资决策流程等）。

## 3. 可视化视图（7 个）

| 视图 | 呈现 | 技术 | 回答的问题 |
|---|---|---|---|
| **① 概览仪表盘** | 总制度数、层级分布饼图、领域分布柱图、生命周期状态、年度发布趋势折线、关系/矛盾计数 | recharts | "公司制度整体面貌如何" |
| **② 制度体系树** | 4 级效力层级 × 领域的多级可展开树，钻取到具体制度 | 自绘树 | "制度层级结构是否完整" |
| **③ 制度关系图谱** | 节点=制度，边=6 类关系，矛盾红色高亮、可过滤关系类型 | react-force-graph-2d（已装） | "制度间如何关联、哪里有矛盾" |
| **④ 分类矩阵** | 治理领域 × 效力层级 热力矩阵，色深=制度数量，空格=覆盖缺口 | 自绘网格 | "哪些领域层级缺失" |
| **⑤ 流程图集** | 选中制度/流程 → mermaid 业务流程图，含角色与决策节点 | mermaid（已装） | "制度背后的流程怎么走" |
| **⑥ 生命周期看板** | 生效/修订中/即将到期/已废止 四列看板，到期预警 | 看板列 | "哪些制度要动、哪些过期" |
| **⑦ AI 健康度分析** | AI 扫描全库 → 覆盖缺口/老化预警/矛盾热点/优化建议，**结论主动高亮到图谱与矩阵** | LLMClient + 渲染 | "制度体系哪里不健康、怎么优化" |

### 3.1 AI 分析"主动注入"可视化（关键交互）
"AI 分析后，将数据主动展示到可视化框架中" —— 分析不只是出一段文字，而是**结构化事件驱动各视图更新**：

```
POST /api/policy-atlas/analyze  (SSE)
  event: thought     "正在统计各领域制度覆盖度..."
  event: item {type:'coverage_gap', category:'科技创新', level:'具体规章制度', severity:'high', desc:'该领域仅有基本制度，缺少操作细则'}
  event: item {type:'aging_warning', policy_ids:['p_21','p_22'], avg_age:'8.2年', desc:'生产安全类制度平均老化严重'}
  event: item {type:'conflict_hotspot', policy_ids:['p_07','p_15'], field:'差旅住宿标准', desc:'财务部与行政部标准口径冲突'}
  event: item {type:'highlight', node_ids:['p_07','p_15','p_21','p_22'], reason:'需关注'}
  event: item {type:'recommendation', priority:'high', title:'建议修订生产安全管理制度', target_ids:['p_21']}
  event: text        "综合健康度评分：72/100 ..."（叙事结论）
  event: done        {score:72}
```
前端收到 `highlight.node_ids` → 在**关系图谱**高亮这些节点、在**矩阵**对应格闪烁、在**看板**标注。分析结论同时沉淀到侧栏"分析报告"区，可导出。

## 4. 数据模型（SQLite）

```sql
-- 制度
CREATE TABLE policy (
  id TEXT PRIMARY KEY,
  code TEXT,                 -- 制度编号 如 ZD-CW-2024-003
  title TEXT NOT NULL,
  category TEXT,             -- 治理领域
  level TEXT,                -- 效力层级 charter/basic/specific/guide
  department TEXT,           -- 责任部门
  version TEXT,              -- v2024
  effective_date TEXT,
  expire_date TEXT,
  status TEXT,               -- draft/effective/revising/expiring/abolished
  keywords TEXT,             -- 逗号分隔
  summary TEXT,
  parent_id TEXT,            -- 上下位
  content_ref TEXT,          -- 关联到 policy_kb 文档（二期）
  created_at INTEGER,
  updated_at INTEGER
);

-- 制度关系
CREATE TABLE policy_relation (
  id TEXT PRIMARY KEY,
  source_id TEXT, target_id TEXT,
  type TEXT,                 -- parent/supersede/reference/detail/conflict/synergy
  note TEXT,
  weight REAL DEFAULT 1
);

-- 业务流程
CREATE TABLE policy_process (
  id TEXT PRIMARY KEY,
  policy_id TEXT,
  name TEXT,
  mermaid TEXT,              -- mermaid flowchart 源码
  trigger TEXT,              -- 触发条件
  roles TEXT,                -- 涉及角色 逗号分隔
  steps_json TEXT            -- 结构化步骤（可选）
);

-- AI 分析结果缓存
CREATE TABLE policy_analysis (
  id TEXT PRIMARY KEY,
  kind TEXT,                 -- health/coverage/conflict
  result_json TEXT,
  created_at INTEGER
);
```

> 与 [05 知识库](./05_knowledge_base.md) 的关系：本页的 `policy` 表是**结构化治理层**（层级/分类/关系/流程），`policy_kb`（Qdrant）是**语义检索层**（条款全文向量）。二期 `content_ref` 关联两者，AI 分析可同时用结构化统计 + 语义检索。

## 5. API（`/api/policy-atlas/*`，Flask Blueprint）

| Method | Path | 用途 |
|---|---|---|
| GET | `/overview` | 仪表盘统计（各层级/领域/状态计数、年度趋势、关系计数） |
| GET | `/hierarchy` | 体系树（按 level + parent 组装） |
| GET | `/graph?relation_types=` | 关系图谱 nodes+edges（可按关系类型过滤） |
| GET | `/matrix` | 领域×层级矩阵 |
| GET | `/lifecycle` | 生命周期看板分组 |
| GET | `/processes` / `/processes/<policy_id>` | 流程图集 |
| GET | `/policies?category=&level=&status=&q=` | 制度列表（筛选/搜索） |
| GET | `/policies/<id>` | 制度详情（含关系、流程） |
| POST | `/policies` | 新增制度（动态） |
| PUT | `/policies/<id>` | 编辑制度 |
| DELETE | `/policies/<id>` | 删除制度 |
| POST | `/analyze` | **AI 健康度分析（SSE，主动注入可视化）** |
| POST | `/seed` | （重）置国企示例数据（演示/初始化） |

## 6. 前端结构

```
frontend/src/components/policy-atlas/
├── PolicyAtlasPage.tsx        # 容器：顶栏 + 视图切换 Tab + 右侧 AI 分析抽屉
├── OverviewDashboard.tsx      # ① 仪表盘（recharts）
├── HierarchyTree.tsx          # ② 体系树
├── RelationGraph.tsx          # ③ 关系图谱（react-force-graph-2d，复用专家图谱范式）
├── CategoryMatrix.tsx         # ④ 分类矩阵热力图
├── ProcessFlows.tsx           # ⑤ mermaid 流程图集
├── LifecycleKanban.tsx        # ⑥ 生命周期看板
├── AnalysisPanel.tsx          # ⑦ AI 分析面板（SSE + 主动高亮分发）
├── PolicyDetailDrawer.tsx     # 制度详情抽屉
└── usePolicyAtlas.ts          # 数据 hook（拉取 + 状态）
```
- 路由：新增 `AppMode = 'policy'`；侧边栏增设"制度全景"入口；进入后整页展示（与其他专题并列）。
- 设计风格统一：复用 [03 §4](./03_frontend_design.md) 设计 token（主色 #2563eb、slate 灰阶）。

## 7. 与既有架构的关系

- **本期落地**（真实可跑）：基于**当前运行的 Flask + React 栈**实现，结构化数据 + AI 分析（DeepSeek）先行，用**国企示例种子数据**立即可视化。无需等待 Qdrant/FastAPI 迁移。
- **二期增强**（接入 [02/05](./02_overall_architecture.md)）：
  - `content_ref` 接入 `policy_kb` 向量库，AI 分析叠加语义检索（条款级矛盾、相似度）。
  - 迁入 FastAPI + 统一 SSE 事件协议（[04 §7](./04_backend_design.md)）。
  - 接入制度文件上传 → 自动解析入库（FileParser，[06](./06_ocr_excel_doc_parsing.md)）。
  - 制度审查专题可"从全景图谱选中制度 → 进入审查"，二者打通。

## 8. 验收

- 7 个视图全部可用，种子数据下信息丰富、布局合理。
- 关系图谱矛盾红色高亮、可按关系类型过滤。
- AI 分析流式输出，`highlight` 事件能在图谱/矩阵/看板**主动高亮**对应制度。
- 制度可增删改（动态）；分析报告可查看。
- 国企视角完备：效力层级、治理领域、生命周期、"三重一大"等流程齐全。

---

> 回到：[README 索引](./README.md)　|　相关：[05 知识库](./05_knowledge_base.md)、[07 专题工作台 §制度审查](./07_topic_workspaces.md)
