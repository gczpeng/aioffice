# 03. 前端迁移重构说明

## 1. 前端目标

在 `aioffice/frontend` 中新增智能报销工作台，保持对话驱动和场景工作台风格。

不要原样迁移 `AiAssistWork/frontend/src/pages/ExpensePage.jsx`。

应该保留其业务流程：

```text
选择类型 → 上传材料 → AI识别 → 填写确认 → 生成文档
```

但重构为：

```text
对话触发 → 报销工作台 → 状态驱动组件 → 结构化预览
```

## 2. 新增文件

```text
frontend/src/types/reimbursement.ts
frontend/src/api/reimbursementApi.ts
frontend/src/components/reimbursement/
├── ReimbursementWorkspace.tsx
├── TemplateMatchPanel.tsx
├── MaterialUploadPanel.tsx
├── FieldReviewPanel.tsx
├── GenerateResultPanel.tsx
├── ReimbursementStatusBar.tsx
└── FieldStatusTag.tsx
```

## 3. AppMode 扩展

新增：

```ts
export type AppMode =
  | 'chat'
  | 'docs'
  | 'reimbursement'
  | 'expert'
  | 'template_center';
```

如果当前只支持 `docs` 和 `expert`，先增加 `reimbursement`，不要强制改完整模式系统。

## 4. reimbursement.ts 类型定义

```ts
export type ReimbursementScenarioType =
  | 'travel'
  | 'reception'
  | 'office_purchase'
  | 'other';

export type ReimbursementStage =
  | 'intent_confirmed'
  | 'template_selected'
  | 'materials_uploaded'
  | 'recognizing'
  | 'field_preview'
  | 'waiting_user_fill'
  | 'confirmed'
  | 'generating'
  | 'generated'
  | 'error';

export type FieldSource = 'profile' | 'ai' | 'rule' | 'manual';

export type FieldStatus =
  | 'profile_filled'
  | 'auto_filled'
  | 'rule_filled'
  | 'missing'
  | 'low_confidence'
  | 'conflict'
  | 'modified'
  | 'confirmed';

export interface Template {
  id: number;
  name: string;
  description?: string;
  module: string;
  scenario_type?: ReimbursementScenarioType;
  file_path?: string;
  is_active: boolean;
  created_at?: string;
}

export interface Material {
  id: number;
  task_id?: number;
  user_id?: number;
  file_name: string;
  file_path: string;
  material_type?: string;
  ocr_text?: string;
  confidence?: number;
  created_at?: string;
}

export interface MaterialSummary {
  material_id: number;
  material_type?: string;
  summary: string;
}

export interface FormField {
  field_key: string;
  field_label: string;
  value: string;
  source: FieldSource;
  status: FieldStatus;
  required: boolean;
  field_type: 'text' | 'date' | 'number' | 'select' | 'textarea';
  options?: string[] | null;
  confidence?: number;
  evidence?: string;
}

export interface PreviewResponse {
  task_id: number;
  scenario_type: ReimbursementScenarioType;
  materials_summary: MaterialSummary[];
  form_fields: FormField[];
  missing_fields: string[];
  conflict_fields?: string[];
  low_confidence_fields?: string[];
}

export interface GeneratedFile {
  id: number;
  task_id: number;
  file_name: string;
  file_path: string;
  file_type: 'docx' | 'pdf' | 'zip';
  created_at?: string;
}

export interface GenerateResponse {
  task_id: number;
  files: GeneratedFile[];
  zip_file?: GeneratedFile;
}
```

## 5. reimbursementApi.ts

必须实现：

```ts
detectScenario(message)
getTemplates(scenarioType)
createReimbursementTask(body)
uploadMaterials({ taskId, userId, files })
previewReimbursement(body)
confirmFields(body)
generateReimbursement(body)
getDownloadUrl(fileId)
```

要求：

1. 使用 axios。
2. 统一 unwrap `{code,message,data}`。
3. 文件上传使用 FormData。
4. 下载文件只返回 URL。
5. 不在 API 层写 UI 逻辑。

## 6. ReimbursementWorkspace 组件设计

### 状态

```ts
const [stage, setStage] = useState<ReimbursementStage>('intent_confirmed');
const [taskId, setTaskId] = useState<number | null>(null);
const [scenarioType, setScenarioType] = useState<ReimbursementScenarioType>('travel');
const [templates, setTemplates] = useState<Template[]>([]);
const [selectedTemplateIds, setSelectedTemplateIds] = useState<number[]>([]);
const [materials, setMaterials] = useState<Material[]>([]);
const [previewData, setPreviewData] = useState<PreviewResponse | null>(null);
const [formFields, setFormFields] = useState<FormField[]>([]);
const [generateResult, setGenerateResult] = useState<GenerateResponse | null>(null);
```

### 主要动作

```ts
handleCreateTask()
handleSelectTemplates()
handleMaterialsUploaded()
handleStartPreview()
handleConfirmFields()
handleGenerate()
handleReset()
```

### 状态驱动渲染

```tsx
if (stage === 'intent_confirmed') {
  return <TemplateMatchPanel />;
}

if (stage === 'template_selected') {
  return <MaterialUploadPanel />;
}

if (stage === 'field_preview' || stage === 'waiting_user_fill') {
  return <FieldReviewPanel />;
}

if (stage === 'generated') {
  return <GenerateResultPanel />;
}
```

## 7. 组件说明

### TemplateMatchPanel

功能：

- 根据报销场景加载模板。
- 支持多模板勾选。
- 默认全选。
- 无模板时提示用户去模板中心上传。

### MaterialUploadPanel

功能：

- 支持多文件上传。
- 展示上传材料列表。
- 展示材料类型、置信度、摘要。
- 上传后触发预览。

### FieldReviewPanel

功能：

- 展示字段列表。
- 按字段状态展示标签。
- 缺失必填字段高亮。
- 支持编辑字段。
- 用户编辑后状态改为 `modified`。
- 用户确认后状态改为 `confirmed`。
- 必填字段未填时禁止生成。

### GenerateResultPanel

功能：

- 展示生成的 docx。
- 展示 zip。
- 支持下载。
- 支持返回修改。
- 支持发起新的报销。

### FieldStatusTag

状态文案：

```text
profile_filled: 个人档案
auto_filled: AI识别
rule_filled: 规则推导
missing: 待补充
low_confidence: 低置信度
conflict: 冲突
modified: 已修改
confirmed: 已确认
```

## 8. 接入 App.tsx

新增：

```tsx
import ReimbursementWorkspace from './components/reimbursement/ReimbursementWorkspace';
```

增加渲染：

```tsx
<div style={{ display: appMode === 'reimbursement' ? 'block' : 'none', height: '100%' }}>
  <ReimbursementWorkspace />
</div>
```

增加入口按钮：

```tsx
<button onClick={() => setAppMode('reimbursement')}>
  智能报销
</button>
```

第一阶段可用按钮进入；第二阶段再由对话识别进入。

## 9. useSessions 扩展建议

将 session 扩展为可保存报销状态：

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

现阶段可以先在 `ReimbursementWorkspace` 本地状态中完成流程，后续再持久化到 session。

## 10. 前端禁止事项

1. 不要把 ExpensePage.jsx 原样复制。
2. 不要强制引入 Ant Design。
3. 不要破坏 ReviewWorkspace。
4. 不要破坏 ExpertDBWorkspace。
5. 不要把所有状态都堆在 App.tsx。
6. 不要在前端伪造生成文件。
7. 不要绕过后端直接 mock 全流程。
