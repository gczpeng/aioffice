/**
 * AI Office 平台级助手对话消息类型。
 * 对话首页（AssistantHome）与 useSessions 共用，用于自然语言驱动的场景分发。
 */

export type AssistantRole = 'user' | 'assistant' | 'system';

/** 消息关联的场景大类（对齐 detectScenario 返回的 scenario）。 */
export type AssistantScenario = 'docs' | 'reimbursement' | 'expert' | 'unknown';

export interface AssistantMessage {
  id: string;
  role: AssistantRole;
  content: string;
  createdAt: number;
  scenario?: AssistantScenario;
  meta?: Record<string, unknown>;
}
