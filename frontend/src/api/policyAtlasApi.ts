/**
 * 制度全景 API 封装 —— 复用 app/http 统一客户端（自动解包 {code, message, data}）。
 * analyze 为 SSE 流式，复用 app/sse 统一解析，提供 onEvent 回调逐事件处理。
 */
import { http, API_BASE_URL } from '../app/http';
import { streamSSE } from '../app/sse';
import type {
  PolicyConstants, Policy, Overview, Hierarchy, GraphData, Matrix, Lifecycle, PolicyProcess,
} from '../types/policyAtlas';

export const policyAtlasApi = {
  constants: () => http.get<PolicyConstants>('/api/policy-atlas/constants').then(r => r.data),
  overview: () => http.get<Overview>('/api/policy-atlas/overview').then(r => r.data),
  hierarchy: () => http.get<Hierarchy>('/api/policy-atlas/hierarchy').then(r => r.data),
  graph: (relationTypes?: string[]) =>
    http.get<GraphData>('/api/policy-atlas/graph', {
      params: relationTypes?.length ? { relation_types: relationTypes.join(',') } : {},
    }).then(r => r.data),
  matrix: () => http.get<Matrix>('/api/policy-atlas/matrix').then(r => r.data),
  lifecycle: () => http.get<Lifecycle>('/api/policy-atlas/lifecycle').then(r => r.data),
  processes: (policyId?: string) =>
    http.get<PolicyProcess[]>('/api/policy-atlas/processes', { params: policyId ? { policy_id: policyId } : {} }).then(r => r.data),
  policies: (params: { category?: string; level?: string; status?: string; q?: string } = {}) =>
    http.get<Policy[]>('/api/policy-atlas/policies', { params }).then(r => r.data),
  policy: (id: string) => http.get<Policy>(`/api/policy-atlas/policies/${id}`).then(r => r.data),
  createPolicy: (data: Partial<Policy>) => http.post<Policy>('/api/policy-atlas/policies', data).then(r => r.data),
  updatePolicy: (id: string, data: Partial<Policy>) => http.put<Policy>(`/api/policy-atlas/policies/${id}`, data).then(r => r.data),
  deletePolicy: (id: string) => http.delete(`/api/policy-atlas/policies/${id}`).then(r => r.data),
  seed: (force = false) => http.post('/api/policy-atlas/seed', { force }).then(r => r.data),
};

/** SSE 流式 AI 分析。onEvent 收到每个 {event, data}。signal 供中断。 */
export function streamAnalysis(onEvent: (event: string, data: any) => void, signal?: AbortSignal): Promise<void> {
  return streamSSE({
    url: `${API_BASE_URL}/api/policy-atlas/analyze`,
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal,
    onEvent,
  });
}
