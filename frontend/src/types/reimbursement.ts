/**
 * 智能报销前端类型定义 —— 对齐后端 API 契约（doc/04_api_contract.md）。
 * source/status/stage 等枚举与后端 constants.py 一致。
 */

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

export type FieldType = 'text' | 'date' | 'number' | 'select' | 'textarea';

export interface UserProfile {
  id: number;
  name?: string;
  department?: string;
  employee_no?: string;
  phone?: string;
  email?: string;
  bank_name?: string;
  bank_account?: string;
  account_name?: string;
  default_approver?: string;
  default_cost_center?: string;
  created_at?: string;
  updated_at?: string;
}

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
  field_type: FieldType;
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

export interface ReimbursementTask {
  id: number;
  user_id?: number;
  template_id?: number | null;
  template_ids?: number[] | null;
  scenario_type: ReimbursementScenarioType;
  status: string;
  stage: ReimbursementStage;
  created_at?: string;
  updated_at?: string;
}

export interface ScenarioDetectResult {
  scenario: string;
  sub_scenario: string | null;
  confidence: number;
  next_action: string;
}

export interface HistoryItem {
  task_id: number;
  scenario_type?: ReimbursementScenarioType;
  status?: string;
  stage?: ReimbursementStage;
  created_at?: string;
  updated_at?: string;
  file_count: number;
}

export interface HistoryResponse {
  total: number;
  items: HistoryItem[];
}

// ── 文案映射（供 FieldStatusTag / StatusBar 使用）──────────────────────

export const FIELD_STATUS_LABELS: Record<FieldStatus, string> = {
  profile_filled: '个人档案',
  auto_filled: 'AI识别',
  rule_filled: '规则推导',
  missing: '待补充',
  low_confidence: '低置信度',
  conflict: '冲突',
  modified: '已修改',
  confirmed: '已确认',
};

export const FIELD_SOURCE_LABELS: Record<FieldSource, string> = {
  profile: '档案',
  ai: 'AI',
  rule: '规则',
  manual: '手填',
};

export const SCENARIO_LABELS: Record<ReimbursementScenarioType, string> = {
  travel: '差旅费',
  reception: '业务招待费',
  office_purchase: '办公费',
  other: '其他',
};

export const STAGE_LABELS: Record<ReimbursementStage, string> = {
  intent_confirmed: '选择类型',
  template_selected: '上传材料',
  materials_uploaded: '上传材料',
  recognizing: '识别中',
  field_preview: '填写确认',
  waiting_user_fill: '填写确认',
  confirmed: '确认完成',
  generating: '生成中',
  generated: '生成完成',
  error: '出错',
};

/** StatusBar 主流程阶段顺序（合并同义阶段） */
export const STAGE_FLOW: ReimbursementStage[] = [
  'intent_confirmed',
  'template_selected',
  'field_preview',
  'confirmed',
  'generated',
];

/** 把任意 stage 归并到 STAGE_FLOW 中的主阶段索引，用于进度条定位 */
export function stageFlowIndex(stage: ReimbursementStage): number {
  if (stage === 'materials_uploaded' || stage === 'recognizing' || stage === 'waiting_user_fill')
    return 2; // 归入 field_preview 阶段
  if (stage === 'generating') return 4;
  const idx = STAGE_FLOW.indexOf(stage);
  return idx === -1 ? 0 : idx;
}

// ── 会话持久化 ──────────────────────────────────────────────────────────

/** 报销会话持久化状态：写入 session.reimbursement，支持跨会话/刷新恢复报销现场。 */
export interface ReimbursementSessionState {
  taskId?: number | null;
  scenarioType?: ReimbursementScenarioType;
  stage: ReimbursementStage;
  selectedTemplateIds: number[];
  materials: Material[];
  previewData?: PreviewResponse | null;
  formFields: FormField[];
  generateResult?: GenerateResponse | null;
}
