# aioffice 智能报销交互重构 GLM 编码指导文档

> 目标：把当前 `aioffice` 中已经迁移完成的“智能报销”模块，从“传统步骤页搬运版”重构为“对话驱动 + 场景工作台”的智能办公体验。
>
> 本文档可直接交给 GLM / Claude Code / Codex 类模型作为编码说明。

---

## 1. 当前问题判断

当前代码已经完成了报销能力迁移，但交互效果仍然像 `AiAssistWork` 的传统流程页：

```text
选择类型 → 上传材料 → 填写确认 → 确认完成 → 生成完成
```

从当前实现看：

1. `App.tsx` 默认仍以 `docs` 模式启动，首页标题仍是 `AI Docs 内容审查`，智能报销只是底部 mode toggle 里的一个切换项。
2. `ReimbursementWorkspace` 被作为一个独立 full-page 工作台挂载，进入后有独立顶栏、返回按钮、场景标题。
3. `ReimbursementStatusBar` 仍然是 5 步进度条，视觉上就是传统表单流程。
4. `TemplateMatchPanel` 仍要求用户先选择报销类型和模板，再进入材料上传。
5. `FieldReviewPanel` 把“确认字段”和“生成文档”串在同一个按钮里，缺少 AI 辅助确认和生成前检查的感觉。
6. `useSessions` 目前只保存文档审查相关状态，没有保存对话消息、场景类型和报销任务状态。

这导致用户看到的不是“我和 AI 说我要报销，然后系统自动进入差旅报销处理”，而是“我点击智能报销菜单，然后按步骤填表”。

---

## 2. 本次重构目标

### 2.1 产品目标

将智能报销从传统流程页重构为：

```text
用户自然语言输入
        ↓
AI 判断场景
        ↓
AI 展示处理计划
        ↓
自动打开报销场景工作台
        ↓
用户上传材料
        ↓
AI 自动识别 / 匹配模板 / 填字段
        ↓
用户只处理待确认、待补充、冲突字段
        ↓
AI 生成报销单和材料包
```

### 2.2 视觉目标

不要再让用户一进入报销模块就看到大型步骤条。

推荐视觉效果：

```text
┌──────────────────────────────────────────────┐
│ AI Office 智能办公助手                         │
│ 你可以说：帮我报销上周出差费用 / 审查合同...   │
│ [ 输入框 + 上传附件 + 发送按钮 ]              │
├──────────────────────────────────────────────┤
│ 用户：我要报销上周去上海出差的费用             │
│ AI：已识别为「差旅报销」。我会帮你完成：       │
│    1. 匹配差旅报销模板                         │
│    2. 识别发票 / 行程单 / 水单                 │
│    3. 自动填写可识别字段                       │
│    4. 标出需要补充的信息                       │
│    5. 生成报销单和材料包                       │
├──────────────────────────────────────────────┤
│ 场景工作台：差旅报销                           │
│ ┌────────────┬─────────────────────────────┐ │
│ │ 材料区      │ AI 处理结果 / 待确认字段      │ │
│ │ 上传材料    │ 自动填写、待补充、冲突提示     │ │
│ └────────────┴─────────────────────────────┘ │
└──────────────────────────────────────────────┘
```

---

## 3. 交互设计要求

## 3.1 首页不再默认叫 AI Docs 内容审查

当前首页默认偏向文档审查。重构后首页应是平台级入口：

```text
AI Office 智能办公助手
```

输入框 placeholder 改为：

```text
请描述你要处理的办公事项，例如：我要报销上周去上海出差的费用
```

快捷入口可以保留，但弱化为示例 chip：

```text
智能报销
合同审查
专家库查询
模板管理
```

不要把 `AI Docs 审查 / 智能报销 / 专家库` 做成主要 tab 视觉。

### 推荐页面布局

```text
AssistantHome
├── 顶部标题：AI Office 智能办公助手
├── 输入区：自然语言描述 + 附件上传
├── 示例任务 chips
├── 对话消息流
└── 当前场景工作台 SceneWorkspace
```

---

## 3.2 用户通过自然语言触发报销

用户输入：

```text
我要报销上周去上海出差的费用
```

系统调用：

```ts
detectScenario(message)
```

如果返回：

```json
{
  "scenario": "reimbursement",
  "sub_scenario": "travel",
  "confidence": 0.9,
  "next_action": "ask_upload_materials"
}
```

前端应：

1. 创建或更新当前 session。
2. 将当前场景设置为 `reimbursement`。
3. 将报销子场景设置为 `travel`。
4. 显示 AI 回复。
5. 展开报销工作台，但不是跳转到传统全屏步骤页。

### AI 回复示例

```text
我判断这是「差旅报销」场景。

我会帮你完成：
1. 匹配差旅报销模板
2. 识别发票、行程单、水单等材料
3. 自动填写可识别字段
4. 标出需要你补充或确认的信息
5. 生成报销申请单和材料包

请先上传相关材料。
```

---

## 3.3 报销工作台应是“AI 引导面板”，不是步骤页

当前 `ReimbursementWorkspace` 有：

```text
顶栏：智能报销 / 差旅费
大型 5 步进度条
选择报销类型与模板
下一步：上传材料
```

重构后改成：

```text
场景卡片：差旅报销
AI 状态：等待上传材料
推荐模板：差旅费报销单 / 如无模板则提示
材料区：拖拽或点击上传
处理进度：材料分类 → OCR → 字段抽取 → 字段合并
结果区：自动填充字段 / 待补充字段 / 冲突字段
```

### 不推荐继续突出显示

```text
1 选择类型
2 上传材料
3 填写确认
4 确认完成
5 生成完成
```

这可以保留为内部状态，但不要作为主视觉。

---

## 3.4 报销流程用户体验

### 阶段 A：意图识别完成

显示：

```text
已识别场景：差旅报销
可信度：90%
你可以直接上传材料，我会自动识别并匹配模板。
```

如果用户说的是：

```text
我要报销接待客户吃饭的费用
```

则显示：

```text
已识别场景：业务招待费
```

如果识别不确定：

```text
我猜你是要处理报销事项，请确认报销类型：
[差旅费] [业务招待费] [办公费] [其他]
```

注意：只有识别不确定时才让用户选择类型。

---

### 阶段 B：模板匹配

如果有模板：

```text
已匹配 2 个可用模板：
✓ 差旅费报销单
✓ 出差审批关联单

我会在生成时一并填充这些模板。
```

用户可以点“调整模板”，但默认不要求先手动选择。

如果没有模板：

```text
当前没有可用的差旅报销模板。
你可以：
1. 先上传模板
2. 继续上传材料，我先帮你识别并整理字段
```

这里不要让流程卡死在“请至少选择一个模板”。

---

### 阶段 C：材料上传

材料上传区域文案：

```text
上传发票、行程单、水单、邀请函等材料。
可以一次上传多份，AI 会自动分类。
```

上传后立即显示：

```text
已识别 3 份材料：
- 发票.pdf：发票，置信度 91%
- 上海行程单.png：行程记录，置信度 88%
- 酒店水单.jpg：水单，置信度 84%

正在抽取字段...
```

不要让用户还要再点“开始识别预览”，可以自动触发 preview。

保留手动按钮作为兜底：

```text
重新识别
```

---

### 阶段 D：AI 识别与字段合并

展示 AI 处理过程，而不是只显示 loading：

```text
AI 正在处理：
✓ 材料分类完成
✓ OCR 文本识别完成
✓ 报销字段抽取完成
✓ 个人档案字段合并完成
→ 正在检查缺失项和冲突项
```

如果后端没有流式进度，前端可以先用本地模拟进度。

---

### 阶段 E：字段确认

不要把所有字段平铺成普通表单。

应按 AI 办公逻辑分组：

```text
AI 已自动处理
├── 来自个人档案：申请人、部门、银行卡号
├── 来自材料识别：发票号、金额、日期
├── 规则推导：报销类别、附件数量

需要你处理
├── 待补充：报销事由
├── 低置信度：出差结束日期
├── 冲突：金额字段存在多个来源
```

默认优先展示“需要用户处理”的字段。

自动填充字段可以折叠：

```text
已自动填写 15 项
[展开查看]
```

---

### 阶段 F：生成前检查

用户补齐字段后，不要直接一个按钮“确认并生成”。

推荐分两步：

```text
生成前检查
✓ 必填字段已填写
✓ 已选择模板 2 个
✓ 已上传材料 3 份
✓ 无冲突字段
✓ 可生成报销单和材料包

[生成报销材料包]
```

如果仍有问题：

```text
还有 2 项需要处理：
- 报销事由未填写
- 出差结束日期置信度较低，请确认
```

---

### 阶段 G：生成完成

显示：

```text
报销材料已生成完成

生成文件：
- 差旅费报销单.docx
- 出差审批关联单.docx
- 报销材料包.zip

你可以下载文件，或返回修改字段后重新生成。
```

按钮：

```text
下载全部材料包
返回修改
发起新的报销
```

---

## 4. 需要修改的核心文件

## 4.1 App.tsx

### 当前问题

当前 `App.tsx` 里：

- `appMode` 默认是 `docs`。
- 报销通过 mode toggle 切换。
- `ReimbursementWorkspace` 是独立 full-page 模式。
- 首页标题仍是 `AI Docs 内容审查`。

### 修改目标

新增平台级 `assistant` 模式。

```ts
type AppMode =
  | 'assistant'
  | 'docs'
  | 'reimbursement'
  | 'expert';
```

默认：

```ts
const [appMode, setAppMode] = useState<AppMode>('assistant');
```

新增状态：

```ts
const [messages, setMessages] = useState<AssistantMessage[]>([]);
const [activeScenario, setActiveScenario] = useState<'docs' | 'reimbursement' | 'expert' | null>(null);
const [activeSubScenario, setActiveSubScenario] = useState<string | null>(null);
```

新增提交函数：

```ts
async function handleAssistantSubmit(text: string, files?: File[]) {
  appendUserMessage(text);

  const result = await detectScenario(text);

  if (result.scenario === 'reimbursement') {
    setActiveScenario('reimbursement');
    setActiveSubScenario(result.sub_scenario || 'other');

    appendAssistantMessage(buildReimbursementGuideMessage(result.sub_scenario));
    setAppMode('assistant');
    return;
  }

  if (result.scenario === 'expert') {
    setActiveScenario('expert');
    appendAssistantMessage('我会进入专家库帮你查询相关专家。');
    return;
  }

  // 默认作为文档审查或普通助手处理
}
```

在 assistant 页面中渲染：

```tsx
<AssistantHome
  messages={messages}
  onSubmit={handleAssistantSubmit}
  onQuickStart={handleQuickStart}
/>

{activeScenario === 'reimbursement' && (
  <ReimbursementWorkspace
    embedded
    initialScenarioType={activeSubScenario as ReimbursementScenarioType}
    onEmitMessage={appendAssistantMessage}
  />
)}
```

---

## 4.2 新增 AssistantHome.tsx

路径：

```text
frontend/src/components/assistant/AssistantHome.tsx
```

职责：

1. 显示平台级标题。
2. 显示自然语言输入框。
3. 显示附件上传入口。
4. 显示快捷示例。
5. 显示消息流。
6. 承载当前场景工作台。

建议结构：

```tsx
interface AssistantHomeProps {
  messages: AssistantMessage[];
  onSubmit: (text: string, files?: File[]) => void;
  children?: React.ReactNode;
}
```

UI：

```text
AI Office 智能办公助手
[textarea: 请描述你要处理的办公事项...]

快捷开始：
[我要报销出差费用] [帮我审查合同] [找专家]

消息流
当前场景工作台
```

---

## 4.3 新增 assistant 类型

路径：

```text
frontend/src/types/assistant.ts
```

内容：

```ts
export type AssistantRole = 'user' | 'assistant' | 'system';

export interface AssistantMessage {
  id: string;
  role: AssistantRole;
  content: string;
  createdAt: number;
  scenario?: 'docs' | 'reimbursement' | 'expert' | 'unknown';
  meta?: Record<string, any>;
}
```

---

## 4.4 修改 useSessions.ts

### 当前问题

当前 session 只存：

```ts
mainFile
standardFile
prompt
reviewResult
```

它是文档审查 session，不是 AI Office 通用 session。

### 修改目标

扩展为：

```ts
export interface Session {
  id: string;
  title: string;
  createdAt: number;
  mode: 'assistant' | 'docs' | 'reimbursement' | 'expert';
  status: 'new' | 'processing' | 'reviewing' | 'complete' | 'error';

  messages: AssistantMessage[];

  docs?: DocsSessionState;
  reimbursement?: ReimbursementSessionState;
  expert?: ExpertSessionState;
}
```

保留兼容旧字段，或者迁移为：

```ts
docs: {
  mainFile,
  standardFile,
  prompt,
  reviewResult
}
```

新增：

```ts
export interface ReimbursementSessionState {
  taskId?: number;
  scenarioType?: ReimbursementScenarioType;
  stage: ReimbursementStage;
  selectedTemplateIds: number[];
  materials: Material[];
  previewData?: PreviewResponse;
  formFields: FormField[];
  generateResult?: GenerateResponse;
}
```

---

## 4.5 修改 ReimbursementWorkspace.tsx

### 当前问题

当前 `ReimbursementWorkspace`：

- 内部默认 `scenarioType = 'travel'`。
- 进入后第一件事仍是选择类型和模板。
- 使用独立顶栏和返回按钮。
- 本地状态不会写回 session。
- 上传材料后还要用户点“开始识别预览”。
- 字段确认和生成串在一个按钮中。

### 修改目标

组件变为“可嵌入的场景工作台”。

Props 改为：

```ts
interface Props {
  embedded?: boolean;
  initialScenarioType?: ReimbursementScenarioType;
  sessionState?: ReimbursementSessionState;
  onSessionStateChange?: (patch: Partial<ReimbursementSessionState>) => void;
  onEmitMessage?: (message: string) => void;
  onClose?: () => void;
}
```

初始化：

```ts
const [scenarioType, setScenarioType] = useState<ReimbursementScenarioType>(
  props.initialScenarioType || sessionState?.scenarioType || 'other'
);
```

如果 `initialScenarioType` 有值，跳过大面积选择类型 UI。

### 新的阶段逻辑

```text
intent_confirmed
  - AI 已识别场景
  - 自动加载模板
  - 展示模板匹配摘要
  - 用户可调整

waiting_materials
  - 上传材料
  - 上传后自动 preview

analyzing
  - 展示 AI 处理过程

field_review
  - 展示需要用户处理的字段
  - 自动填充字段折叠

ready_to_generate
  - 生成前检查清单

generated
  - 下载结果
```

由于现有类型里没有 `waiting_materials`、`analyzing`、`ready_to_generate`，可先映射到现有：

```text
waiting_materials  → template_selected
analyzing          → recognizing
ready_to_generate  → confirmed
```

但 UI 文案不要用旧步骤文案。

---

## 4.6 修改 ReimbursementStatusBar.tsx

### 当前问题

当前状态条就是传统步骤条。

### 修改目标

替换为轻量 AI 状态摘要。

新组件名建议：

```text
ReimbursementAiProgress.tsx
```

显示：

```text
AI 处理状态
✓ 场景识别：差旅报销
✓ 模板匹配：已匹配 2 个模板
✓ 材料识别：已识别 3 份材料
✓ 字段填充：自动填写 15 项
! 待处理：2 项
```

不要显示 1、2、3、4、5 的步骤编号。

---

## 4.7 修改 TemplateMatchPanel.tsx

### 当前问题

它现在是“选择报销类型与模板”。

### 修改目标

变为“AI 已匹配模板”。

组件名可改为：

```text
TemplateInsightPanel.tsx
```

展示：

```text
已识别场景：差旅报销
已匹配模板：2 个
[差旅报销单] [出差审批关联单]
```

默认不要要求用户先点“下一步”。

如果有模板，自动创建任务并进入上传材料。

如果无模板：

```text
当前没有可用模板，但你仍可以先上传材料，AI 会先帮你整理字段。
```

操作：

```text
[上传材料]
[调整模板]
[去模板中心上传模板]
```

---

## 4.8 修改 MaterialUploadPanel.tsx

### 当前问题

上传后仍需要手动点“开始识别预览”。

### 修改目标

上传成功后自动调用 preview。

```ts
async function handleUpload(files: File[]) {
  const newMats = await uploadMaterials(...);
  setMaterials(...);
  onEmitMessage?.(`已收到 ${newMats.length} 份材料，我开始识别并抽取字段。`);
  await handlePreview();
}
```

注意避免状态未更新导致 preview 使用旧 materials，可将新旧材料合并后传入：

```ts
const allMaterials = [...materials, ...newMats];
await handlePreview(allMaterials);
```

---

## 4.9 修改 FieldReviewPanel.tsx

### 当前问题

所有字段平铺显示，像普通表单。

### 修改目标

分成两个区域：

```text
需要你处理
- missing
- low_confidence
- conflict

AI 已处理
- profile_filled
- auto_filled
- rule_filled
- confirmed
```

默认展开“需要你处理”，折叠“AI 已处理”。

统计：

```text
自动填写 15 项｜待补充 2 项｜低置信度 1 项｜冲突 0 项
```

按钮改为：

```text
[确认这些信息]
```

确认后进入 `ready_to_generate` / `confirmed` 阶段，展示生成前检查清单。

不要直接生成。

---

## 4.10 新增 GenerateReadyPanel.tsx

路径：

```text
frontend/src/components/reimbursement/GenerateReadyPanel.tsx
```

显示：

```text
生成前检查

✓ 必填字段已填写
✓ 已选择模板 2 个
✓ 已上传材料 3 份
✓ 无冲突字段

可以生成：
- 差旅费报销单
- 报销材料包 ZIP

[生成报销材料包]
[返回修改]
```

点击“生成报销材料包”再调用 `generateReimbursement()`。

---

## 4.11 修改 GenerateResultPanel.tsx

生成完成后要体现 AI 完成任务，而不是普通结果页。

文案：

```text
我已为你生成报销材料。

生成文件：
- 差旅费报销单.docx
- 报销材料包.zip

你可以下载后提交到公司系统。
```

操作：

```text
[下载全部材料包]
[查看生成的 Word]
[返回修改]
[发起新的报销]
```

---

## 5. 推荐组件结构

```text
frontend/src/components/
├── assistant/
│   ├── AssistantHome.tsx
│   ├── AssistantComposer.tsx
│   ├── AssistantMessageList.tsx
│   ├── AssistantQuickActions.tsx
│   └── SceneWorkspaceContainer.tsx
└── reimbursement/
    ├── ReimbursementWorkspace.tsx
    ├── ReimbursementAiProgress.tsx
    ├── TemplateInsightPanel.tsx
    ├── MaterialUploadPanel.tsx
    ├── RecognitionProgressPanel.tsx
    ├── FieldReviewPanel.tsx
    ├── GenerateReadyPanel.tsx
    ├── GenerateResultPanel.tsx
    └── FieldStatusTag.tsx
```

---

## 6. 交互文案规范

### 6.1 避免的文案

不要再强调：

```text
第一步
第二步
下一步
选择类型
填写确认
确认完成
```

### 6.2 推荐文案

使用 AI 助手语气：

```text
我已识别为「差旅报销」。
我已帮你匹配到 2 个模板。
请上传相关材料，我会自动识别。
已自动填写 15 项，还有 2 项需要你确认。
信息已准备好，可以生成报销材料包。
```

---

## 7. 样式调整方向

新增或修改 CSS：

```text
frontend/src/styles/assistant.css
frontend/src/styles/reimbursement.css
```

### 7.1 首页样式

```text
assistant-page
assistant-card
assistant-title
assistant-composer
assistant-message-list
assistant-message--user
assistant-message--assistant
assistant-scene-card
```

### 7.2 报销工作台样式

```text
rb-workbench-card
rb-ai-summary
rb-ai-progress
rb-material-zone
rb-field-group
rb-field-group--attention
rb-generate-checklist
```

### 7.3 不推荐保留

```text
大号 steps 状态条
整页蓝色 topbar
强烈的返回按钮
传统后台卡片堆叠
```

---

## 8. 具体编码任务拆分

## Phase 1：搭建对话式首页

### Task 1.1 新增 AssistantHome

创建：

```text
frontend/src/components/assistant/AssistantHome.tsx
frontend/src/components/assistant/AssistantComposer.tsx
frontend/src/components/assistant/AssistantMessageList.tsx
frontend/src/components/assistant/AssistantQuickActions.tsx
frontend/src/types/assistant.ts
frontend/src/styles/assistant.css
```

实现：

1. 平台级首页标题。
2. 对话输入。
3. 快捷示例。
4. 消息流。
5. children 作为场景工作台区域。

### Task 1.2 修改 App.tsx

1. 默认 `appMode` 改为 `assistant`。
2. 引入 `AssistantHome`。
3. 新增 `messages` 状态。
4. 用户输入时调用 `detectScenario`。
5. 命中 reimbursement 后显示 AI 回复并挂载 `ReimbursementWorkspace`。
6. 保留原 AI Docs 和专家库，但改为从 assistant 触发或快捷入口进入。

---

## Phase 2：把报销工作台嵌入对话流

### Task 2.1 修改 ReimbursementWorkspace Props

改为支持：

```ts
embedded?: boolean;
initialScenarioType?: ReimbursementScenarioType;
onEmitMessage?: (message: string) => void;
onClose?: () => void;
```

### Task 2.2 移除 full-page 顶栏依赖

当 `embedded=true` 时：

1. 不显示蓝色顶栏。
2. 不显示大号返回按钮。
3. 只显示场景卡片标题：

```text
差旅报销工作台
```

### Task 2.3 场景识别后自动进入材料上传

如果 `initialScenarioType` 已有值：

1. 自动加载模板。
2. 如果有模板，默认选中。
3. 自动创建 task。
4. 直接显示材料上传区域。
5. 保留“调整模板”折叠项。

---

## Phase 3：模板面板改造

### Task 3.1 重命名或重构 TemplateMatchPanel

从：

```text
选择报销类型与模板
```

改为：

```text
AI 已识别报销场景
```

核心显示：

```text
场景：差旅报销
模板：已匹配 2 个
```

### Task 3.2 模板缺失时不卡死

如果 `templates.length === 0`：

允许继续上传材料。

提示：

```text
当前没有可用模板。我可以先帮你识别材料并整理字段，稍后再上传模板生成正式文档。
```

---

## Phase 4：材料上传后自动识别

### Task 4.1 修改 handleUpload

上传材料后自动触发 preview。

伪代码：

```ts
const handleUpload = async (files: File[]) => {
  setUploading(true);
  const newMats = await uploadMaterials({ taskId, files });
  const allMats = [...materials, ...newMats];
  setMaterials(allMats);

  onEmitMessage?.(`已收到 ${newMats.length} 份材料，我开始识别。`);

  await handlePreview(allMats);
};
```

### Task 4.2 修改 handlePreview 入参

当前 `handlePreview()` 使用 state 里的 `materials`。

改成：

```ts
const handlePreview = async (targetMaterials = materials) => {
  ...
  material_ids: targetMaterials.map((m) => m.id)
}
```

---

## Phase 5：字段确认体验改造

### Task 5.1 FieldReviewPanel 分组

分组：

```ts
const attentionFields = formFields.filter(f =>
  f.status === 'missing' ||
  f.status === 'low_confidence' ||
  f.status === 'conflict'
);

const autoFields = formFields.filter(f =>
  f.status === 'profile_filled' ||
  f.status === 'auto_filled' ||
  f.status === 'rule_filled' ||
  f.status === 'confirmed' ||
  f.status === 'modified'
);
```

默认只展开 attentionFields。

### Task 5.2 增加字段统计

显示：

```text
自动填写 X 项
待补充 Y 项
低置信度 Z 项
冲突 N 项
```

### Task 5.3 确认按钮只确认，不生成

当前按钮 `确认并生成` 改为：

```text
确认这些信息
```

调用 `confirmFields()` 后进入 `confirmed` 阶段。

---

## Phase 6：生成前检查

### Task 6.1 新增 GenerateReadyPanel

创建：

```text
frontend/src/components/reimbursement/GenerateReadyPanel.tsx
```

Props：

```ts
interface Props {
  formFields: FormField[];
  materials: Material[];
  selectedTemplateIds: number[];
  onGenerate: () => void;
  onBack: () => void;
  generating: boolean;
}
```

检查项：

1. 必填字段是否完整。
2. 是否存在 conflict。
3. 是否有模板。
4. 是否有材料。
5. 是否有低置信度字段。

允许低置信度继续生成，但要提示。

### Task 6.2 generate 单独触发

在 `ReimbursementWorkspace` 中新增：

```ts
const [generating, setGenerating] = useState(false);
```

`handleConfirm` 只负责确认字段：

```ts
await confirmFields(...);
setStage('confirmed');
```

新增：

```ts
const handleGenerate = async () => {
  setGenerating(true);
  const result = await generateReimbursement(...);
  setGenerateResult(result);
  setStage('generated');
}
```

---

## Phase 7：会话持久化

### Task 7.1 扩展 useSessions

将报销状态写入 session。

新增：

```ts
reimbursement?: ReimbursementSessionState;
messages: AssistantMessage[];
mode: AppMode;
```

### Task 7.2 ReimbursementWorkspace 状态回写

每次状态变化时：

```ts
onSessionStateChange?.({
  taskId,
  scenarioType,
  stage,
  selectedTemplateIds,
  materials,
  previewData,
  formFields,
  generateResult,
});
```

### Task 7.3 切换会话后恢复报销状态

如果 activeSession.reimbursement 存在：

```ts
setActiveScenario('reimbursement');
```

并把状态传给 `ReimbursementWorkspace`。

---

## 9. 后端是否需要修改

本次主要是前端交互重构。

后端已有：

```text
POST /api/scenario/detect
```

可以先继续用关键词识别。

建议轻微增强：

1. 当 message 命中合同关键词时返回 `docs` 或 `contract_review`。
2. 当 message 命中专家关键词时返回 `expert`。
3. 让 `next_action` 更明确：
   - `ask_upload_materials`
   - `ask_upload_document`
   - `open_expert_workspace`

---

## 10. 验收标准

### 10.1 首页体验

- [ ] 首页标题是 `AI Office 智能办公助手`，不是 `AI Docs 内容审查`。
- [ ] 用户可以直接输入“我要报销出差费用”。
- [ ] 系统自动识别为智能报销。
- [ ] 页面显示 AI 回复，而不是直接跳进传统步骤页。
- [ ] 报销工作台嵌入在对话流下方。

### 10.2 报销体验

- [ ] 用户不用先手动选择“差旅费”才能开始。
- [ ] 系统能根据 `detectScenario` 的 `sub_scenario` 初始化报销场景。
- [ ] 有模板时自动匹配并默认选中。
- [ ] 无模板时不会卡死。
- [ ] 上传材料后自动识别。
- [ ] 字段按“需要处理”和“AI 已处理”分组。
- [ ] “确认字段”和“生成文档”拆成两个动作。
- [ ] 生成前有检查清单。

### 10.3 代码结构

- [ ] 新增 assistant 组件目录。
- [ ] ReimbursementWorkspace 支持 embedded 模式。
- [ ] useSessions 支持 messages 和 reimbursement state。
- [ ] 原 ReviewWorkspace 不被破坏。
- [ ] 专家库入口不被破坏。
- [ ] 报销 API 不被破坏。

---

## 11. 给 GLM 的总控提示词

可以将以下内容直接复制给 GLM：

```text
你现在要修改 aioffice 项目中的智能报销交互。

当前问题：
智能报销虽然已经迁移进 aioffice，但界面仍然像传统步骤页：选择类型、上传材料、填写确认、确认完成、生成完成。用户期望的是 aioffice 的对话驱动交互：用户输入“我要报销出差费用”，系统自动识别为差旅报销，展示 AI 处理计划，并在对话流下方嵌入报销工作台。

请按以下目标重构：

1. 首页从 “AI Docs 内容审查” 改为 “AI Office 智能办公助手”。
2. 新增 assistant 组件：
   - AssistantHome
   - AssistantComposer
   - AssistantMessageList
   - AssistantQuickActions
   - types/assistant.ts
3. App.tsx 默认进入 assistant 模式。
4. 用户提交消息时调用 detectScenario。
5. 如果识别为 reimbursement，则：
   - 追加 AI 回复
   - 设置 activeScenario = reimbursement
   - 设置 initialScenarioType = result.sub_scenario
   - 在对话流下方嵌入 ReimbursementWorkspace
6. ReimbursementWorkspace 增加 embedded 模式，不再强制显示 full-page 顶栏和大步骤条。
7. 如果 initialScenarioType 已有值，不要让用户先手动选择类型；自动加载模板并进入材料上传。
8. 模板缺失时不要卡死，允许用户先上传材料并整理字段。
9. 材料上传成功后自动触发 preview，不要要求用户再点“开始识别预览”。
10. FieldReviewPanel 改为分组展示：
    - 需要你处理：missing / low_confidence / conflict
    - AI 已处理：profile_filled / auto_filled / rule_filled / modified / confirmed
11. “确认并生成”拆成两个动作：
    - 确认这些信息
    - 生成报销材料包
12. 新增 GenerateReadyPanel，展示生成前检查清单。
13. useSessions 扩展支持 messages 和 reimbursement 状态，方便后续恢复会话。
14. 不要破坏原有 AI Docs 审查和专家库功能。
15. 不要重写后端，除非需要轻微增强 scenario detect。

请分阶段修改，并在每阶段说明改了哪些文件、为什么改、如何验证。
```

---

## 12. 最终期望效果

用户看到的不是：

```text
智能报销
1 选择类型 → 2 上传材料 → 3 填写确认 → 4 确认完成 → 5 生成完成
```

而是：

```text
AI Office 智能办公助手

用户：我要报销上周去上海出差的费用

AI：我判断这是「差旅报销」场景。
我会帮你识别材料、匹配模板、自动填字段，并生成报销材料包。

[差旅报销工作台]
- 已匹配模板：差旅费报销单
- 请上传发票、行程单、水单等材料
- AI 会自动识别并整理字段
```

这才符合 `aioffice` 后续作为多场景智能办公平台的产品方向。
