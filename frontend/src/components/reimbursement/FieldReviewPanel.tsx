import { useState } from 'react';
import { CheckCircle2, AlertTriangle, ChevronDown, ChevronRight, ArrowLeft } from 'lucide-react';
import type { FormField, PreviewResponse, FieldStatus } from '../../types/reimbursement';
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

const ATTENTION_STATUSES: ReadonlySet<FieldStatus> = new Set(['missing', 'low_confidence', 'conflict']);

/** 字段审阅面板 —— 按「需要你处理 / AI 已处理」分组，默认展开待处理、折叠已自动填写。确认只确认，不再直接生成。 */
const FieldReviewPanel: React.FC<Props> = ({
  previewData,
  formFields,
  onFieldChange,
  onConfirm,
  confirming,
  onBack,
  error,
}) => {
  const [showAuto, setShowAuto] = useState(false);

  const attention = formFields.filter((f) => ATTENTION_STATUSES.has(f.status));
  const auto = formFields.filter((f) => !ATTENTION_STATUSES.has(f.status));
  const stats = {
    missing: formFields.filter((f) => f.status === 'missing').length,
    low: formFields.filter((f) => f.status === 'low_confidence').length,
    conflict: formFields.filter((f) => f.status === 'conflict').length,
  };
  const missingRequired = formFields.filter((f) => f.required && !(f.value || '').trim());
  const canConfirm = missingRequired.length === 0;

  const renderField = (f: FormField) => {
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
  };

  return (
    <div className="rb-panel">
      <h3 className="rb-panel__title">
        <CheckCircle2 size={18} /> 字段确认
      </h3>
      <p className="rb-panel__desc">
        我已自动填写个人档案、材料识别与规则推导的字段。请补充或确认下方待处理项，确认后进入生成前检查。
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

      <div className="rb-field-stats">
        自动填写 {auto.length} 项｜待补充 {stats.missing}｜低置信度 {stats.low}｜冲突 {stats.conflict}
      </div>

      {attention.length > 0 ? (
        <div className="rb-field-group rb-field-group--attention">
          <div className="rb-field-group__title">
            <AlertTriangle size={15} /> 需要你处理（{attention.length}）
          </div>
          <div className="rb-field-list">{attention.map(renderField)}</div>
        </div>
      ) : (
        <div className="rb-tip rb-tip--info">所有字段已就绪，无待处理项。</div>
      )}

      <div className="rb-field-group">
        <button className="rb-field-group__toggle" onClick={() => setShowAuto((v) => !v)}>
          {showAuto ? <ChevronDown size={15} /> : <ChevronRight size={15} />} 已自动填写 {auto.length} 项
        </button>
        {showAuto && <div className="rb-field-list">{auto.map(renderField)}</div>}
      </div>

      <div className="rb-action-row">
        {canConfirm ? (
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
        <button onClick={onConfirm} disabled={!canConfirm || confirming}>
          {confirming ? '确认中…' : '确认这些信息'}
        </button>
      </div>
    </div>
  );
};

export default FieldReviewPanel;
