import { useState, useRef, useCallback } from 'react';
import type { ChatMessage, AIAction } from '../types/expert';

const API_BASE = import.meta.env.VITE_API_BASE_URL || `http://${window.location.hostname}:8000`;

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
        ? `${API_BASE}/api/expert/ai/agent`
        : `${API_BASE}/api/expert/ai/chat`;

      const body: any = { message: content, action };
      if (isAgentMode) {
        body.history = buildHistory(messages);
        delete body.action;
      }

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: abortController.signal,
      });

      if (!res.ok || !res.body) {
        throw new Error(`HTTP ${res.status}`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (line.startsWith('event: ')) {
            continue;
          }
          if (line.startsWith('data: ')) {
            try {
              const data = JSON.parse(line.slice(6));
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
            } catch {
              // Skip malformed data
            }
          }
        }
      }
    } catch (e: any) {
      if (e.name !== 'AbortError') {
        setMessages(prev => prev.map(m =>
          m.id === assistantMsgId
            ? { ...m, content: m.content || `请求失败: ${e.message}` }
            : m
        ));
      }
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
