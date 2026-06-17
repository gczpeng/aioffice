import { useState } from 'react';
import { Session } from '../hooks/useSessions';
import { Plus, FileText, Trash2, ChevronLeft, ChevronRight, Sparkles, Database, Users, Receipt } from 'lucide-react';
import type { AppMode } from '../types/expert';
import { SCENARIO_LABELS, STAGE_LABELS } from '../types/reimbursement';

interface Props {
  sessions: Session[];
  activeSessionId: string;
  onSwitch: (id: string) => void;
  onCreate: () => void;
  onDelete: (id: string) => void;
  mode?: AppMode;
  onNavigate?: (mode: AppMode) => void;
}

// 统一专题导航入口（始终可见）
const NAV_ITEMS: { mode: AppMode; label: string; icon: React.ReactNode }[] = [
  { mode: 'assistant', label: '智能助手', icon: <Sparkles size={14} /> },
  { mode: 'policy', label: '制度全景', icon: <Database size={14} /> },
  { mode: 'docs', label: 'Docx 审查', icon: <FileText size={14} /> },
  { mode: 'reimbursement', label: '报销助手', icon: <Receipt size={14} /> },
  { mode: 'expert', label: '人才库', icon: <Users size={14} /> },
];

const Sidebar: React.FC<Props> = ({
  sessions,
  activeSessionId,
  onSwitch,
  onCreate,
  onDelete,
  mode = 'assistant',
  onNavigate,
}) => {
  const [collapsed, setCollapsed] = useState(false);

  const formatTime = (ts: number) => {
    const d = new Date(ts);
    return `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`;
  };

  const getStatusLabel = (s: Session) => {
    if (s.reimbursement) {
      const sc = s.reimbursement.scenarioType ? SCENARIO_LABELS[s.reimbursement.scenarioType] : '报销';
      return `${sc}·${STAGE_LABELS[s.reimbursement.stage] ?? ''}`;
    }
    if (s.messages && s.messages.length > 0 && !s.mainFile) return `${s.messages.length} 条对话`;
    if (s.status === 'reviewing') return '审查中...';
    if (s.status === 'complete' && s.reviewResult) {
      return `${s.reviewResult.items.length}个问题`;
    }
    if (s.status === 'error') return '出错';
    return '新会话';
  };

  const brandText =
    mode === 'expert'
      ? '人才库'
      : mode === 'reimbursement'
        ? '智能报销'
        : mode === 'docs'
          ? 'AI Docs 审查'
          : mode === 'policy'
            ? '制度全景'
            : 'AI Office';

  const showSessionList = mode === 'assistant' || mode === 'docs';

  // 统一专题导航（无 onNavigate 时降级为不显示，保持向后兼容）
  const showNav = !!onNavigate;

  if (collapsed) {
    return (
      <div className="sidebar sidebar--collapsed">
        <button className="sidebar__toggle" onClick={() => setCollapsed(false)}>
          <ChevronRight size={16} />
        </button>
        <button className="sidebar__new-btn sidebar__new-btn--icon" onClick={onCreate} title="新建会话">
          <Plus size={18} />
        </button>
      </div>
    );
  }

  return (
    <div className="sidebar">
      <div className="sidebar__header">
        <span className="sidebar__brand">{brandText}</span>
        <button className="sidebar__toggle" onClick={() => setCollapsed(true)}>
          <ChevronLeft size={16} />
        </button>
      </div>

      {showNav && (
        <div className="sidebar__nav">
          {NAV_ITEMS.map(item => (
            <div
              key={item.mode}
              className={`sidebar__item ${mode === item.mode ? 'sidebar__item--active' : ''}`}
              onClick={() => onNavigate?.(item.mode)}
            >
              <div className="sidebar__item-icon">{item.icon}</div>
              <div className="sidebar__item-content">
                <div className="sidebar__item-title">{item.label}</div>
              </div>
            </div>
          ))}
        </div>
      )}

      {showSessionList && (
        <>
          <button className="sidebar__new-btn" onClick={onCreate}>
            <Plus size={16} /> 新建会话
          </button>

          <div className="sidebar__list">
            {sessions.map((s) => (
              <div
                key={s.id}
                className={`sidebar__item ${s.id === activeSessionId ? 'sidebar__item--active' : ''}`}
                onClick={() => onSwitch(s.id)}
              >
                <div className="sidebar__item-icon">
                  <FileText size={14} />
                </div>
                <div className="sidebar__item-content">
                  <div className="sidebar__item-title">{s.title}</div>
                  <div className="sidebar__item-meta">
                    <span className="sidebar__item-status">{getStatusLabel(s)}</span>
                    <span className="sidebar__item-time">{formatTime(s.createdAt)}</span>
                  </div>
                </div>
                <button
                  className="sidebar__item-delete"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDelete(s.id);
                  }}
                  title="删除会话"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            ))}
          </div>
        </>
      )}

      {mode === 'expert' && (
        <div className="sidebar__list" style={{ padding: '16px' }}>
          <div style={{ color: '#64748b', fontSize: 12, lineHeight: 1.6 }}>
            专家库管理模式。
            <br />
            <br />
            可通过右上角"添加专家"按钮录入，或在 AI 面板中使用检索、匹配、分析功能。
          </div>
        </div>
      )}

      {mode === 'reimbursement' && (
        <div className="sidebar__list" style={{ padding: '16px' }}>
          <div style={{ color: '#64748b', fontSize: 12, lineHeight: 1.6 }}>
            智能报销工作台。
            <br />
            <br />
            返回智能助手，用自然语言「我要报销出差费用」即可启动 AI 引导式报销。
          </div>
        </div>
      )}
    </div>
  );
};

export default Sidebar;
