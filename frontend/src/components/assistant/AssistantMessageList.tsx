import { Sparkles, User } from 'lucide-react';
import type { AssistantMessage } from '../../types/assistant';

interface Props {
  messages: AssistantMessage[];
}

/** 对话消息流 —— user/assistant 气泡，assistant 文案保留换行。 */
const AssistantMessageList: React.FC<Props> = ({ messages }) => {
  if (messages.length === 0) return null;
  return (
    <div className="assistant-message-list">
      {messages.map((m) => (
        <div key={m.id} className={`assistant-message assistant-message--${m.role}`}>
          <div className="assistant-message__avatar">
            {m.role === 'user' ? <User size={14} /> : <Sparkles size={14} />}
          </div>
          <div className="assistant-message__bubble">
            <div className="assistant-message__role">{m.role === 'user' ? '我' : 'AI 助手'}</div>
            <div className="assistant-message__content">{m.content}</div>
          </div>
        </div>
      ))}
    </div>
  );
};

export default AssistantMessageList;
