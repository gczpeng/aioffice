import { useState } from 'react';
import { Session } from '../hooks/useSessions';
import { Plus, FileText, Trash2, ChevronLeft, ChevronRight } from 'lucide-react';

interface Props {
  sessions: Session[];
  activeSessionId: string;
  onSwitch: (id: string) => void;
  onCreate: () => void;
  onDelete: (id: string) => void;
  mode?: 'docs' | 'reimbursement' | 'expert';
}

const Sidebar: React.FC<Props> = ({ sessions, activeSessionId, onSwitch, onCreate, onDelete, mode = 'docs' }) => {
  const [collapsed, setCollapsed] = useState(false);

  const formatTime = (ts: number) => {
    const d = new Date(ts);
    return `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`;
  };

  const getStatusLabel = (s: Session) => {
    if (s.status === 'reviewing') return '审查中...';
    if (s.status === 'complete' && s.reviewResult) {
      return `${s.reviewResult.items.length}个问题`;
    }
    if (s.status === 'error') return '出错';
    return '新会话';
  };

  const brandText =
    mode === 'expert' ? '专家库' : mode === 'reimbursement' ? '智能报销' : 'AI Docs 审查';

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

      {mode === 'docs' && (
        <>
          <button className="sidebar__new-btn" onClick={onCreate}>
            <Plus size={16} /> 新建会话
          </button>

          <div className="sidebar__list">
            {sessions.map(s => (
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
                  onClick={(e) => { e.stopPropagation(); onDelete(s.id); }}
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
            <br /><br />
            可通过右上角"添加专家"按钮录入，或在 AI 面板中使用检索、匹配、分析功能。
          </div>
        </div>
      )}

      {mode === 'reimbursement' && (
        <div className="sidebar__list" style={{ padding: '16px' }}>
          <div style={{ color: '#64748b', fontSize: 12, lineHeight: 1.6 }}>
            智能报销工作台。
            <br /><br />
            选择报销类型 → 上传材料 → AI 识别 → 确认字段 → 生成报销文档。
          </div>
        </div>
      )}
    </div>
  );
};

export default Sidebar;
