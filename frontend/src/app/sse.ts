/* eslint-disable @typescript-eslint/no-explicit-any -- SSE 客户端透传后端动态 JSON 事件，
   data 结构由各端点决定、调用方自行解释，用 any 避免每个调用点都写类型断言。 */
/**
 * app/sse.ts — 统一 SSE 客户端
 *
 * 收敛全平台 4 处手写 SSE 解析（专家聊天 / 专家抽取 / Docx 审查 / 制度分析）。
 * 统一职责：fetch + getReader、按 \n\n 分块、event:/data: 配对、AbortController、
 * 非 JSON data 保留原始字符串、AbortError 静默处理。
 *
 * 设计原则（实事求是）：后端当前事件名（thought/item/phase/highlight/score/text...）
 * 尚未标准化为方案目标态（text.delta/review.issue/...）。因此本解析器只产出
 * 「原始 event 名 + 解析后的 data」，由调用方按各自端点解释；下方 StreamEvent
 * 联合是后端标准化后的目标态类型，当前仅作契约文档，不强制。
 */

/** 目标态事件协议（方案 5.5/6.3）。后端事件名标准化后可直接对齐。 */
export type StreamEvent =
  | { type: 'text.delta'; content: string }
  | { type: 'thought.delta'; content: string }
  | { type: 'tool.call'; tool: any }
  | { type: 'tool.result'; result: any }
  | { type: 'review.issue'; issue: any }
  | { type: 'field.evidence'; field: any }
  | { type: 'citation'; citation: any }
  | { type: 'table'; table: any }
  | { type: 'chart'; chart: any }
  | { type: 'file.ready'; file: any }
  | { type: 'task.progress'; progress: any }
  | { type: 'error'; message: string; code?: string }
  | { type: 'done'; usage?: any };

export interface SSEHandlers {
  /** 每个完整 SSE 事件块：event 名 + 解析后的 data（JSON 或原始字符串）+ 原始 data 文本。 */
  onEvent?: (event: string, data: any, raw: string) => void;
  /** 流程中发生错误（非用户主动中断）。 */
  onError?: (error: Error) => void;
  /** 流正常读完（含用户主动 abort）。 */
  onDone?: () => void;
}

export interface StreamSSEOptions extends SSEHandlers {
  url: string;
  method?: 'POST' | 'GET';
  headers?: Record<string, string>;
  /** fetch body，支持 FormData（审查）与 JSON.stringify（聊天/分析）。 */
  body?: BodyInit;
  signal?: AbortSignal;
}

/**
 * 发起一个 SSE 流式请求并逐事件回调。返回的 Promise 在流结束或中断时 resolve。
 *
 * 行为等价于现有实现，但解析统一：按 \n\n 切块（SSE 规范），块内累加多行 data:。
 */
export async function streamSSE(opts: StreamSSEOptions): Promise<void> {
  const {
    url,
    method = 'POST',
    headers,
    body,
    signal,
    onEvent,
    onError,
    onDone,
  } = opts;

  try {
    const resp = await fetch(url, { method, headers, body, signal });

    if (!resp.ok) {
      let msg = `HTTP ${resp.status}`;
      try {
        const errBody = await resp.json();
        msg = errBody?.message || errBody?.detail || msg;
      } catch {
        /* 非 JSON 错误体，保留状态码文案 */
      }
      throw new Error(msg);
    }

    if (!resp.body) {
      onDone?.();
      return;
    }

    const reader = resp.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      // SSE 以空行分隔事件块；最后一段可能不完整，留在 buffer 等下次拼接。
      const blocks = buffer.split('\n\n');
      buffer = blocks.pop() || '';

      for (const block of blocks) {
        const lines = block.split('\n');
        let event = 'message';
        const dataParts: string[] = [];

        for (const ln of lines) {
          if (ln.startsWith('event:')) {
            event = ln.slice(6).trim();
          } else if (ln.startsWith('data:')) {
            // SSE 规范：data: 后若有一个前导空格则去掉；trim 兼容现有写法。
            dataParts.push(ln.slice(5).replace(/^ /, ''));
          }
        }

        if (dataParts.length === 0) continue;

        const dataStr = dataParts.join('\n');
        let data: any = dataStr;
        try {
          data = JSON.parse(dataStr);
        } catch {
          /* 非 JSON（纯文本 data），保留原始字符串 */
        }

        onEvent?.(event, data, dataStr);
      }
    }

    onDone?.();
  } catch (err: any) {
    // 用户主动中断不算错误，走 onDone。
    if (err?.name === 'AbortError') {
      onDone?.();
      return;
    }
    onError?.(err instanceof Error ? err : new Error(String(err)));
  }
}
