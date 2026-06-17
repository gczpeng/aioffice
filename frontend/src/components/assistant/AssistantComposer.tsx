import { useRef } from 'react';
import { Send, Paperclip, X, Loader2 } from 'lucide-react';

interface Props {
  value: string;
  onChange: (v: string) => void;
  onSubmit: () => void;
  busy?: boolean;
  pendingFiles: File[];
  onPickFiles: (files: File[]) => void;
  onRemoveFile: (idx: number) => void;
}

/** 自然语言输入区：受控 textarea + 附件 + 发送。回车发送，Shift+回车换行。 */
const AssistantComposer: React.FC<Props> = ({
  value,
  onChange,
  onSubmit,
  busy,
  pendingFiles,
  onPickFiles,
  onRemoveFile,
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const canSend = !busy && (value.trim().length > 0 || pendingFiles.length > 0);

  return (
    <div className="assistant-composer">
      {pendingFiles.length > 0 && (
        <div className="assistant-composer__files">
          {pendingFiles.map((f, i) => (
            <span className="assistant-composer__file" key={`${f.name}-${i}`}>
              <Paperclip size={11} /> {f.name}
              <button className="assistant-composer__file-remove" onClick={() => onRemoveFile(i)} title="移除">
                <X size={11} />
              </button>
            </span>
          ))}
        </div>
      )}

      <textarea
        className="assistant-composer__textarea"
        placeholder="请描述你要处理的办公事项，例如：我要报销上周去上海出差的费用"
        value={value}
        rows={3}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            onSubmit();
          }
        }}
      />

      <input
        ref={fileRef}
        type="file"
        multiple
        className="hidden-input"
        onChange={(e) => {
          if (e.target.files) onPickFiles(Array.from(e.target.files));
          e.target.value = '';
        }}
      />

      <div className="assistant-composer__actions">
        <button
          className="assistant-composer__btn assistant-composer__btn--ghost"
          onClick={() => fileRef.current?.click()}
          title="上传附件（可随报销材料一起处理）"
        >
          <Paperclip size={16} /> 附件
        </button>
        <button className="assistant-composer__btn" onClick={onSubmit} disabled={!canSend}>
          {busy ? <Loader2 size={16} className="spin" /> : <Send size={16} />} 发送
        </button>
      </div>
    </div>
  );
};

export default AssistantComposer;
