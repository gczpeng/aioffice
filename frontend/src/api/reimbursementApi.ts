/**
 * 智能报销 API 封装 —— 复用 app/http 统一客户端（自动解包 {code, message, data}）。
 * 文件上传使用 FormData；下载只返回 URL（由调用方触发下载）。
 * 仅封装网络与解包，不含任何 UI 逻辑。
 */
import { http, API_BASE_URL } from '../app/http';
import type {
  ReimbursementScenarioType,
  Template,
  Material,
  FormField,
  PreviewResponse,
  GenerateResponse,
  ScenarioDetectResult,
  HistoryResponse,
  UserProfile,
  ReimbursementTask,
} from '../types/reimbursement';

export async function detectScenario(message: string): Promise<ScenarioDetectResult> {
  const { data } = await http.post('/api/scenario/detect', { message });
  return data;
}

export async function getTemplates(
  scenarioType?: ReimbursementScenarioType,
): Promise<Template[]> {
  const { data } = await http.get('/api/reimbursement/templates', {
    params: scenarioType ? { scenario_type: scenarioType } : {},
  });
  return data;
}

export async function getUserProfile(userId = 1): Promise<UserProfile> {
  const { data } = await http.get(`/api/reimbursement/profile/${userId}`);
  return data;
}

export async function createReimbursementTask(body: {
  scenario_type: ReimbursementScenarioType;
  user_id?: number;
  template_ids?: number[];
  template_id?: number;
}): Promise<ReimbursementTask> {
  const { data } = await http.post('/api/reimbursement/tasks', body);
  return data;
}

export async function uploadMaterials(params: {
  taskId?: number;
  userId?: number;
  files: File[];
}): Promise<Material[]> {
  const fd = new FormData();
  params.files.forEach((f) => fd.append('files', f));
  if (params.taskId != null) fd.append('task_id', String(params.taskId));
  fd.append('user_id', String(params.userId ?? 1));
  const { data } = await http.post('/api/reimbursement/materials/upload', fd, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return data;
}

export async function previewReimbursement(body: {
  user_id?: number;
  task_id?: number;
  scenario_type: ReimbursementScenarioType;
  template_ids: number[];
  material_ids: number[];
}): Promise<PreviewResponse> {
  const { data } = await http.post('/api/reimbursement/preview', body);
  return data;
}

export async function confirmFields(body: {
  task_id?: number;
  form_fields: FormField[];
}): Promise<{ task_id: number; confirmed: boolean }> {
  const { data } = await http.post('/api/reimbursement/fields/confirm', body);
  return data;
}

export async function generateReimbursement(body: {
  task_id: number;
  template_ids: number[];
  form_fields: FormField[];
}): Promise<GenerateResponse> {
  const { data } = await http.post('/api/reimbursement/generate', body);
  return data;
}

/** 下载只返回 URL，由调用方通过 <a> 或 window.open 触发。 */
export function getDownloadUrl(fileId: number): string {
  return `${API_BASE_URL}/api/reimbursement/download/${fileId}`;
}

export async function getHistory(userId = 1): Promise<HistoryResponse> {
  const { data } = await http.get('/api/reimbursement/history', {
    params: { user_id: userId },
  });
  return data;
}
