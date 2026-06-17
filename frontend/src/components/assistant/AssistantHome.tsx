import { useState } from 'react';
import '../../styles/assistant.css';
import type { AssistantMessage } from '../../types/assistant';
import AssistantComposer from './AssistantComposer';
import AssistantQuickActions from './AssistantQuickActions';
import AssistantMessageList from './AssistantMessageList';

interface Props {
  messages: AssistantMessage[];
  onSubmit: (text: string, files?: File[]) => void;
  onQuickStart: (text: string) => void;
  busy?: boolean;
  children?: React.ReactNode;
}

/** AI Office 平台级首页：标题 + 对话输入 + 快捷入口 + 消息流 + 场景工作台挂载区。 */
const AssistantHome: React.FC<Props> = ({ messages, onSubmit, onQuickStart, busy, children }) => {
  const [input, setInput] = useState('');
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);

  const submit = () => {
    const text = input.trim();
    if (!text && pendingFiles.length === 0) return;
    onSubmit(text, pendingFiles.length ? pendingFiles : undefined);
    setInput('');
    setPendingFiles([]);
  };

  return (
    <div className="assistant-page">
      <div className="assistant-page__inner">
        <h1 className="assistant-title">AI Office 智能办公助手</h1>
        <p className="assistant-subtitle">用自然语言描述你要处理的办公事项，我来识别场景并帮你完成。</p>

        <AssistantComposer
          value={input}
          onChange={setInput}
          onSubmit={submit}
          busy={busy}
          pendingFiles={pendingFiles}
          onPickFiles={(files) => setPendingFiles((prev) => [...prev, ...files])}
          onRemoveFile={(idx) => setPendingFiles((prev) => prev.filter((_, i) => i !== idx))}
        />

        <AssistantQuickActions onQuickStart={onQuickStart} disabled={busy} />

        <AssistantMessageList messages={messages} />

        {children && <div className="assistant-scene-slot">{children}</div>}
      </div>
    </div>
  );
};

export default AssistantHome;
