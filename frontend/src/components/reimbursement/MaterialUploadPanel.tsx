import { useRef } from 'react';
import { UploadCloud, FileText, RefreshCw, ArrowLeft } from 'lucide-react';
import type { Material } from '../../types/reimbursement';

interface Props {
  materials: Material[];
  onUpload: (files: File[]) => void;
  uploading: boolean;
  /** 重新识别兜底（上传后默认自动识别，此按钮用于重试/补传后重识别）。 */
  onRecognize?: () => void;
  onBack: () => void;
  error?: string;
}

const MATERIAL_TYPE_LABELS: Record<string, string> = {
  invoice: '发票',
  travel_record: '行程',
  receipt: '水单',
  invitation: '邀请函',
  other: '其他',
};

const MaterialUploadPanel: React.FC<Props> = ({ materials, onUpload, uploading, onRecognize, onBack, error }) => {
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFiles = (files: FileList | null) => {
    if (files && files.length > 0) onUpload(Array.from(files));
  };

  return (
    <div className="rb-panel">
      <h3 className="rb-panel__title">
        <UploadCloud size={18} /> 上传报销材料
      </h3>
      <p className="rb-panel__desc">
        上传发票、行程单、水单等材料。我会自动 OCR 识别、分类并抽取字段，无需手动点“识别”。
      </p>

      {error && <div className="rb-error-box">{error}</div>}

      <input
        ref={inputRef}
        type="file"
        multiple
        className="hidden-input"
        onChange={(e) => {
          handleFiles(e.target.files);
          e.target.value = '';
        }}
      />
      <div className="rb-upload-zone" onClick={() => inputRef.current?.click()}>
        <div className="rb-upload-zone__icon">
          <UploadCloud size={32} />
        </div>
        {uploading ? '正在上传与识别…' : '点击选择文件（支持多选，可继续追加）'}
      </div>

      {materials.length > 0 && (
        <div className="rb-material-list">
          {materials.map((m) => (
            <div className="rb-material-item" key={m.id}>
              <FileText size={16} className="rb-material-item__icon" />
              <span className="rb-material-item__name">{m.file_name}</span>
              {m.material_type && (
                <span className="rb-material-type">
                  {MATERIAL_TYPE_LABELS[m.material_type] || m.material_type}
                </span>
              )}
              {typeof m.confidence === 'number' && (
                <span className="rb-material-item__meta">置信度 {Math.round(m.confidence * 100)}%</span>
              )}
            </div>
          ))}
        </div>
      )}

      <div className="rb-action-row">
        <span className="rb-action-row__hint">
          {materials.length > 0 ? `已上传 ${materials.length} 份材料` : '上传后我将自动识别并抽取字段'}
        </span>
        <button className="rb-btn-ghost" onClick={onBack}>
          <ArrowLeft size={14} style={{ verticalAlign: 'middle', marginRight: 4 }} /> 返回
        </button>
        {materials.length > 0 && onRecognize && (
          <button className="rb-btn-ghost" onClick={onRecognize} disabled={uploading}>
            <RefreshCw size={14} style={{ verticalAlign: 'middle', marginRight: 4 }} /> 重新识别
          </button>
        )}
      </div>
    </div>
  );
};

export default MaterialUploadPanel;
