/* eslint-disable @typescript-eslint/no-explicit-any -- 通用 HTTP 客户端：请求/响应为动态 JSON，
   默认泛型须为 any 以兼容未显式指定 T 的调用方（如 reimbursementApi 的各方法）。 */
/**
 * app/http.ts — 统一 HTTP 客户端
 *
 * 全平台唯一的 axios 入口：统一 baseURL、超时、信封解包、错误转换。
 * - 信封风格 {code, message, data, request_id}：code===0 取 data，否则抛 ApiError。
 * - 裸返回风格（专家模块等旧接口，无 code 字段）：原样返回，错误体读 {detail}。
 * 兼容两类响应，迁移时只需把各处 axios.create / 裸 fetch 换成此处的 http。
 */
import axios from 'axios';
import type { AxiosInstance, AxiosRequestConfig } from 'axios';

/** 后端基础地址：优先环境变量，默认本机 8000。 */
export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || `http://${window.location.hostname}:8000`;

/** 统一错误：携带业务 code、HTTP status、request_id，方便上层按需展示与追踪。 */
export class ApiError extends Error {
  code: string | number;
  status: number;
  requestId?: string;

  constructor(
    message: string,
    opts: { code?: string | number; status?: number; requestId?: string } = {},
  ) {
    super(message);
    this.name = 'ApiError';
    this.code = opts.code ?? 'UNKNOWN';
    this.status = opts.status ?? 0;
    this.requestId = opts.requestId;
  }
}

/** 单一 axios 实例：所有专题共享。 */
export const http: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  // 上传/OCR/生成等可能较慢，给到 120s；单请求可用 config 覆盖。
  timeout: 120000,
});

// ── 响应拦截：统一解包信封 + 统一错误转换 ─────────────────────
http.interceptors.response.use(
  (resp) => {
    const body = resp.data;
    // 仅当响应体形似信封（含 code 字段）时解包；裸返回原样透传。
    if (body && typeof body === 'object' && 'code' in body) {
      if (body.code === 0 || body.code === 'OK') {
        return { ...resp, data: body.data };
      }
      throw new ApiError(body.message || `接口返回错误码 ${body.code}`, {
        code: body.code,
        status: resp.status,
        requestId: body.request_id,
      });
    }
    return resp;
  },
  (error) => {
    // 网络/超时/非 2xx 统一转为 ApiError，message 兼容信封 message 与旧 detail。
    const resp = error?.response;
    const body = resp?.data;
    const raw = (body && (body.message || body.detail)) || error?.message || '请求失败';
    const message = typeof raw === 'string' ? raw : '请求失败';
    throw new ApiError(message, {
      code: body?.code ?? resp?.status ?? 'NETWORK_ERROR',
      status: resp?.status ?? 0,
      requestId: body?.request_id,
    });
  },
);

/** 便捷方法：直接返回解包后的 data（信封场景取 data，裸返回取整个 body）。 */
export const api = {
  get: <T = any>(url: string, config?: AxiosRequestConfig) =>
    http.get<T>(url, config).then(r => r.data),
  post: <T = any>(url: string, data?: any, config?: AxiosRequestConfig) =>
    http.post<T>(url, data, config).then(r => r.data),
  put: <T = any>(url: string, data?: any, config?: AxiosRequestConfig) =>
    http.put<T>(url, data, config).then(r => r.data),
  delete: <T = any>(url: string, config?: AxiosRequestConfig) =>
    http.delete<T>(url, config).then(r => r.data),
};
