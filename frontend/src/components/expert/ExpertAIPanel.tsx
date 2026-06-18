import { useState, useRef, useEffect } from 'react';
import { Send, Search, Target, BarChart3, MessageSquare, Square } from 'lucide-react';
import type { ChatMessage, AIAction } from '../../types/expert';
import AIMessageContent from './AIMessageContent';

interface Props {
  messages: ChatMessage[];
  isStreaming: boolean;
  sendMessage: (content: string, action?: AIAction) => void;
  stopStreaming: () => void;
  clearMessages: () => void;
}

const ACTION_BUTTONS: { action: AIAction; label: string; icon: React.ReactNode }[] = [
  { action: 'chat', label: '对话', icon: <MessageSquare size={12} /> },
  { action: 'search', label: '检索', icon: <Search size={12} /> },
  { action: 'match', label: '匹配', icon: <Target size={12} /> },
  { action: 'analyze', label: '分析', icon: <BarChart3 size={12} /> },
];

const ExpertAIPanel: React.FC<Props> = ({ messages, isStreaming, sendMessage, stopStreaming, clearMessages }) => {
  const [input, setInput] = useState('');
  const [activeAction, setActiveAction] = useState<AIAction>('chat');
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = () => {
    const text = input.trim();
    if (!text || isStreaming) return;
    sendMessage(text, activeAction);
    setInput('');
    if (textareaRef.current) textareaRef.current.style.height = '40px';
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleInput = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInput(e.target.value);
    const el = e.target;
    el.style.height = '40px';
    el.style.height = Math.min(el.scrollHeight, 120) + 'px';
  };

  return (
    <>
      <div className="ed-ai-header">
        <h3>AI 助手</h3>
        <div className="ed-ai-actions">
          {ACTION_BUTTONS.map(btn => (
            <button
              key={btn.action}
              className={`ed-ai-action-btn ${activeAction === btn.action ? 'ed-ai-action-btn--active' : ''}`}
              onClick={() => setActiveAction(btn.action)}
            >
              {btn.icon} {btn.label}
            </button>
          ))}
        </div>
      </div>

      <div className="ed-ai-messages">
        {messages.length === 0 && (
          <div style={{ color: 'var(--color-text-disabled)', fontSize: 'var(--fs-body)', textAlign: 'center', padding: 32 }}>
            选择操作模式后输入内容开始对话
            <br /><br />
            <span style={{ fontSize: 'var(--fs-xs)' }}>
              <b>对话</b> — 关于专家库的自由问答<br />
              <b>检索</b> — 语义搜索专家<br />
              <b>匹配</b> — 按需求匹配专家<br />
              <b>分析</b> — 分析专家库数据
            </span>
          </div>
        )}
        {messages.map(msg => (
          <div key={msg.id} className={`ed-ai-msg ed-ai-msg--${msg.role}`}>
            {msg.role === 'assistant'
              ? (msg.content ? <AIMessageContent content={msg.content} /> : (isStreaming ? '...' : ''))
              : (msg.content || '')
            }
          </div>
        ))}
        <div ref={messagesEndRef} />
      </div>

      <div className="ed-ai-input-area">
        <div className="ed-ai-input-row">
          <textarea
            ref={textareaRef}
            className="ed-ai-input"
            value={input}
            onChange={handleInput}
            onKeyDown={handleKeyDown}
            placeholder={
              activeAction === 'search' ? '输入搜索条件，如"雷达隐身领域专家"...' :
              activeAction === 'match' ? '描述需求，如"需要隐身材料方向的专家"...' :
              activeAction === 'analyze' ? '输入分析要求，或直接发送"分析"开始...' :
              '输入问题...'
            }
            rows={1}
          />
          {isStreaming ? (
            <button className="ed-ai-send" onClick={stopStreaming} style={{ background: 'var(--color-danger)' }}>
              <Square size={12} />
            </button>
          ) : (
            <button className="ed-ai-send" onClick={handleSend} disabled={!input.trim()}>
              <Send size={12} />
            </button>
          )}
        </div>
      </div>
    </>
  );
};

export default ExpertAIPanel;
