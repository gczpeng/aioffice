import { CheckCircle2, AlertTriangle, ArrowRight, ArrowLeft } from 'lucide-react';
import type { FormField, PreviewResponse } from '../../types/reimbursement';
import FieldStatusTag from './FieldStatusTag';

interface Props {
  previewData: PreviewResponse;
  formFields: FormField[];
  onFieldChange: (fieldKey: string, value: string) => void;
  onConfirm: () => void;
  confirming: boolean;
  onBack: () => void;
  error?: string;
}

const FieldReviewPanel: React.FC<Props> = ({
  previewData,
  formFields,
  onFieldChange,
  onConfirm,
  confirming,
  onBack,
  error,
}) => {
  const missingRequired = formFields.filter((f) => f.required && !(f.value || '').trim());
  const canGenerate = missingRequired.length === 0;

  return (
    <div className="rb-panel">
      <h3 className="rb-panel__title">
        <CheckCircle2 size={18} /> 字段填写与确认
      </h3>
      <p className="rb-panel__desc">
        系统已自动填充个人档案、AI 识别、规则推导的字段。请补充标红的必填项，确认无误后生成文档。
      </p>

      {error && <div className="rb-error-box">{error}</div>}

      {previewData.materials_summary.length > 0 && (
        <div className="rb-summary-grid">
          {previewData.materials_summary.map((s) => (
            <div className="rb-summary-card" key={s.material_id}>
              <div className="rb-summary-card__type">{s.material_type || '材料'}</div>
              <div className="rb-summary-card__text">{s.summary}</div>
            </div>
          ))}
        </div>
      )}

      <div className="rb-field-list">
        {formFields.map((f) => {
          const isEmptyRequired = f.required && !(f.value || '').trim();
          const modifiedCls = f.status === 'modified' ? 'rb-field-row__input--modified' : '';
          return (
            <div className={`rb-field-row ${isEmptyRequired ? 'rb-field-row--missing' : ''}`} key={f.field_key}>
              <label className="rb-field-row__label">
                {f.field_label}
                {f.required && <span className="req">*</span>}
              </label>

              {f.field_type === 'select' ? (
                <select
                  className={`rb-field-row__input ${modifiedCls}`}
                  value={f.value || ''}
                  onChange={(e) => onFieldChange(f.field_key, e.target.value)}
                >
                  <option value="">请选择</option>
                  {(f.options || []).map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              ) : f.field_type === 'textarea' ? (
                <textarea
                  className={`rb-field-row__input ${modifiedCls}`}
                  value={f.value || ''}
                  placeholder={isEmptyRequired ? '请填写' : ''}
                  onChange={(e) => onFieldChange(f.field_key, e.target.value)}
                />
              ) : (
                <input
                  type={f.field_type === 'number' ? 'number' : f.field_type === 'date' ? 'date' : 'text'}
                  className={`rb-field-row__input ${modifiedCls}`}
                  value={f.value || ''}
                  placeholder={isEmptyRequired ? '请填写' : ''}
                  onChange={(e) => onFieldChange(f.field_key, e.target.value)}
                />
              )}

              <div className="rb-field-row__right">
                <FieldStatusTag status={f.status} />
              </div>
            </div>
          );
        })}
      </div>

      <div className="rb-action-row">
        {canGenerate ? (
          <span className="rb-action-row__hint">所有必填项已填写</span>
        ) : (
          <span className="rb-action-row__hint rb-action-row__hint--warn">
            <AlertTriangle size={13} style={{ verticalAlign: 'middle', marginRight: 3 }} />
            还有 {missingRequired.length} 个必填项未填写
          </span>
        )}
        <button className="rb-btn-ghost" onClick={onBack}>
          <ArrowLeft size={14} style={{ verticalAlign: 'middle', marginRight: 4 }} /> 返回
        </button>
        <button onClick={onConfirm} disabled={!canGenerate || confirming}>
          {confirming ? '确认中…' : '确认并生成'}
          <ArrowRight size={14} style={{ verticalAlign: 'middle', marginLeft: 4 }} />
        </button>
      </div>
    </div>
  );
};

export default FieldReviewPanel;
