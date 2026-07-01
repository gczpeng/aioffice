import { useState, useRef, useCallback } from 'react';
import type { ChatMessage, AIAction } from '../types/expert';
import { API_BASE_URL } from '../app/http';
import { streamSSE } from '../app/sse';

export function useExpertChat() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const isStreamingRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const useAgent = useRef(true);

  const addMessage = useCallback((role: ChatMessage['role'], content: string, action?: AIAction) => {
    const msg: ChatMessage = {
      id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      role,
      content,
      timestamp: Date.now(),
      action,
    };
    setMessages(prev => [...prev, msg]);
    return msg;
  }, []);

  const buildHistory = useCallback((currentMessages: ChatMessage[], maxTurns: number = 10): any[] => {
    const recent = currentMessages.slice(-maxTurns * 2);
    return recent
      .filter(m => m.role === 'user' || m.role === 'assistant')
      .map(m => ({ role: m.role, content: m.content }));
  }, []);

  const sendMessage = useCallback(async (content: string, action: AIAction = 'chat') => {
    if (isStreamingRef.current) return;

    addMessage('user', content, action);
    const assistantMsgId = `msg_${Date.now()}_assistant`;
    setMessages(prev => [...prev, {
      id: assistantMsgId,
      role: 'assistant',
      content: '',
      timestamp: Date.now(),
      action,
    }]);

    setIsStreaming(true);
    isStreamingRef.current = true;
    const abortController = new AbortController();
    abortRef.current = abortController;

    try {
      // Use agent endpoint for chat action, legacy endpoint for search/match/analyze
      const isAgentMode = useAgent.current && action === 'chat';
      const endpoint = isAgentMode
        ? `${API_BASE_URL}/api/expert/ai/agent`
        : `${API_BASE_URL}/api/expert/ai/chat`;

      const body: any = { message: content, action };
      if (isAgentMode) {
        body.history = buildHistory(messages);
        delete body.action;
      }

      await streamSSE({
        url: endpoint,
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: abortController.signal,
        onEvent: (_event, data) => {
          if (data && typeof data === 'object') {
            if (data.content) {
              setMessages(prev => prev.map(m =>
                m.id === assistantMsgId
                  ? { ...m, content: m.content + data.content }
                  : m
              ));
            }
            if (data.error) {
              setMessages(prev => prev.map(m =>
                m.id === assistantMsgId
                  ? { ...m, content: m.content + `\n\n[错误] ${data.error}` }
                  : m
              ));
            }
          }
        },
        onError: (err) => {
          setMessages(prev => prev.map(m =>
            m.id === assistantMsgId
              ? { ...m, content: m.content || `请求失败: ${err.message}` }
              : m
          ));
        },
      });
    } finally {
      setIsStreaming(false);
      isStreamingRef.current = false;
      abortRef.current = null;
    }
  }, [addMessage, buildHistory, messages]);

  const stopStreaming = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const clearMessages = useCallback(() => {
    setMessages([]);
  }, []);

  return {
    messages, isStreaming,
    sendMessage, stopStreaming, clearMessages, addMessage,
  };
}
