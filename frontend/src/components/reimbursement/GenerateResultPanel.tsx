import { FileText, Archive, Download, RotateCcw, ArrowLeft } from 'lucide-react';
import type { GenerateResponse } from '../../types/reimbursement';

interface Props {
  result: GenerateResponse;
  onDownload: (fileId: number, fileName: string) => void;
  onBack: () => void;
  onReset: () => void;
  error?: string;
}

/** 生成结果面板 —— AI 完成语气，列出 Word 与材料包，支持下载 / 返回修改 / 发起新报销。 */
const GenerateResultPanel: React.FC<Props> = ({ result, onDownload, onBack, onReset, error }) => (
  <div className="rb-panel">
    <h3 className="rb-panel__title">
      <Archive size={18} /> 报销材料已生成
    </h3>
    <p className="rb-panel__desc">
      我已为你生成报销申请单与材料包，可下载后提交到公司系统。如需调整可返回修改字段后重新生成。
    </p>

    {error && <div className="rb-error-box">{error}</div>}

    <div className="rb-result-files">
      {result.files.map((f) => (
        <div className="rb-result-file" key={f.id}>
          <div className="rb-result-file__icon">
            <FileText size={22} />
          </div>
          <div className="rb-result-file__info">
            <div className="rb-result-file__name">{f.file_name}</div>
            <div className="rb-result-file__type">{f.file_type}</div>
          </div>
          <button onClick={() => onDownload(f.id, f.file_name)}>
            <Download size={14} style={{ verticalAlign: 'middle', marginRight: 4 }} /> 下载
          </button>
        </div>
      ))}

      {result.zip_file && (
        <div className="rb-result-file">
          <div className="rb-result-file__icon rb-result-file__icon--zip">
            <Archive size={22} />
          </div>
          <div className="rb-result-file__info">
            <div className="rb-result-file__name">{result.zip_file.file_name}</div>
            <div className="rb-result-file__type">完整材料包</div>
          </div>
          <button onClick={() => onDownload(result.zip_file!.id, result.zip_file!.file_name)}>
            <Download size={14} style={{ verticalAlign: 'middle', marginRight: 4 }} /> 下载全部材料包
          </button>
        </div>
      )}
    </div>

    <div className="rb-result-actions">
      <button className="rb-btn-ghost" onClick={onBack}>
        <ArrowLeft size={14} style={{ verticalAlign: 'middle', marginRight: 4 }} /> 返回修改
      </button>
      <button onClick={onReset}>
        <RotateCcw size={14} style={{ verticalAlign: 'middle', marginRight: 4 }} /> 发起新的报销
      </button>
    </div>
  </div>
);

export default GenerateResultPanel;
