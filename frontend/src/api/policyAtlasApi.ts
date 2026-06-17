/**
 * 制度全景 API 封装 —— axios + 统一解包 {code, message, data}。
 * analyze 为 SSE 流式，提供 onEvent 回调逐事件处理。
 */
import axios from 'axios';
import type {
  PolicyConstants, Policy, Overview, Hierarchy, GraphData, Matrix, Lifecycle, PolicyProcess,
} from '../types/policyAtlas';

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || `http://${window.location.hostname}:8000`;

const http = axios.create({ baseURL: API_BASE_URL });

http.interceptors.response.use(
  (resp) => {
    const body = resp.data;
    if (body && typeof body === 'object' && 'code' in body) {
      if (body.code === 0) return { ...resp, data: body.data };
      throw new Error(body.message || `接口返回错误码 ${body.code}`);
    }
    return resp;
  },
  (error) => {
    const msg = error?.response?.data?.message || error?.message || '请求失败';
    return Promise.reject(new Error(typeof msg === 'string' ? msg : '请求失败'));
  },
);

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

/** SSE 流式 AI 分析。onEvent 收到每个 {event, data}。返回 AbortController 供中断。 */
export function streamAnalysis(onEvent: (event: string, data: any) => void, signal?: AbortSignal): Promise<void> {
  return fetch(`${API_BASE_URL}/api/policy-atlas/analyze`, {
    method: 'POST',
    signal,
    headers: { 'Content-Type': 'application/json' },
  }).then(async (resp) => {
    if (!resp.body) return;
    const reader = resp.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split('\n\n');
      buffer = blocks.pop() || '';
      for (const block of blocks) {
        const lines = block.split('\n');
        let ev = 'message', payload = '';
        for (const ln of lines) {
          if (ln.startsWith('event:')) ev = ln.slice(6).trim();
          else if (ln.startsWith('data:')) payload += ln.slice(5).trim();
        }
        if (payload) {
          try { onEvent(ev, JSON.parse(payload)); } catch { /* ignore */ }
        }
      }
    }
  });
}
