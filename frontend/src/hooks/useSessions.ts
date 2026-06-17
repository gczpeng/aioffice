import { useState, useCallback, useEffect } from 'react';
import { Paragraph, ReviewItem } from '../types';
import type { AppMode } from '../types/expert';
import type { AssistantMessage } from '../types/assistant';
import type { ReimbursementSessionState } from '../types/reimbursement';

export interface Session {
  id: string;
  title: string;
  createdAt: number;
  status: 'new' | 'processing' | 'reviewing' | 'complete' | 'error';
  /** 会话所属场景大类（默认 assistant 平台首页）。旧数据加载时归一化补全。 */
  mode?: AppMode;
  /** 平台助手对话消息流（assistant 场景）。 */
  messages?: AssistantMessage[];
  /** 报销会话持久化状态（支持跨会话/刷新恢复报销现场）。 */
  reimbursement?: ReimbursementSessionState;
  // ── 旧 docs 审查字段（保留兼容，不删除）──
  mainFile: {
    id: string;
    name: string;
    paragraphs: Paragraph[];
    html?: string;
  } | null;
  standardFile: { id: string; name: string } | null;
  prompt: string;
  reviewResult: {
    items: ReviewItem[];
    thoughts: string;
    isComplete: boolean;
    error?: string;
  } | null;
}

const STORAGE_KEY = 'aioffice_sessions';
const MAX_SESSIONS = 20;

function generateId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return 'xxxx-xxxx-xxxx'.replace(/x/g, () => Math.random().toString(16)[2]);
  }
}

/** 归一化旧会话：补默认 mode/messages，兼容历史 docs 审查数据。 */
function normalizeSession(s: Session): Session {
  if (!s.mode) s.mode = s.mainFile ? 'docs' : 'assistant';
  if (!Array.isArray(s.messages)) s.messages = [];
  return s;
}

function loadSessions(): Session[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed: Session[] = JSON.parse(raw);
      return parsed.map(normalizeSession);
    }
  } catch { /* ignore corrupt data */ }
  return [];
}

function saveSessions(sessions: Session[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions));
}

export function useSessions() {
  const [sessions, setSessions] = useState<Session[]>(() => {
    const loaded = loadSessions();
    return loaded.length > 0 ? loaded : [createEmptySession()];
  });
  const [activeSessionId, setActiveSessionId] = useState<string>(() => {
    const loaded = loadSessions();
    if (loaded.length > 0) return loaded[0].id;
    return sessions[0].id;
  });

  useEffect(() => {
    saveSessions(sessions);
  }, [sessions]);

  const activeSession = sessions.find(s => s.id === activeSessionId) || sessions[0];

  const createSession = useCallback(() => {
    const newSession = createEmptySession();
    setSessions(prev => {
      const updated = [newSession, ...prev];
      return updated.length > MAX_SESSIONS ? updated.slice(0, MAX_SESSIONS) : updated;
    });
    setActiveSessionId(newSession.id);
    return newSession;
  }, []);

  const switchSession = useCallback((id: string) => {
    setActiveSessionId(id);
  }, []);

  const updateSession = useCallback((patch: Partial<Session>) => {
    setSessions(prev => prev.map(s => s.id === activeSessionId ? { ...s, ...patch } : s));
  }, [activeSessionId]);

  const deleteSession = useCallback((id: string) => {
    setSessions(prev => {
      const remaining = prev.filter(s => s.id !== id);
      if (remaining.length === 0) {
        const empty = createEmptySession();
        setActiveSessionId(empty.id);
        return [empty];
      }
      if (id === activeSessionId) {
        setActiveSessionId(remaining[0].id);
      }
      return remaining;
    });
  }, [activeSessionId]);

  return { sessions, activeSession, createSession, switchSession, updateSession, deleteSession };
}

function createEmptySession(): Session {
  return {
    id: generateId(),
    title: '新会话',
    createdAt: Date.now(),
    status: 'new',
    mode: 'assistant',
    messages: [],
    mainFile: null,
    standardFile: null,
    prompt: '',
    reviewResult: null,
  };
}
