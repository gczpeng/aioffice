import { Receipt, FileSearch, Users } from 'lucide-react';

interface Props {
  onQuickStart: (text: string) => void;
  disabled?: boolean;
}

const QUICK_ACTIONS = [
  { icon: Receipt, text: '我要报销上周出差费用' },
  { icon: FileSearch, text: '帮我审查这份合同' },
  { icon: Users, text: '帮我找相关领域的专家' },
];

/** 快捷示例 chip —— 点击直接以预设文案发起一次场景识别。 */
const AssistantQuickActions: React.FC<Props> = ({ onQuickStart, disabled }) => (
  <div className="assistant-quick-actions">
    <span className="assistant-quick-actions__label">快捷开始：</span>
    {QUICK_ACTIONS.map((q) => (
      <button
        key={q.text}
        className="assistant-quick-action"
        disabled={disabled}
        onClick={() => onQuickStart(q.text)}
      >
        <q.icon size={14} /> {q.text}
      </button>
    ))}
  </div>
);

export default AssistantQuickActions;
