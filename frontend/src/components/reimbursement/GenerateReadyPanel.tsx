import { CheckCircle2, AlertTriangle, Loader2, ArrowLeft, FileCheck } from 'lucide-react';
import type { FormField, Material } from '../../types/reimbursement';

interface Props {
  formFields: FormField[];
  materials: Material[];
  selectedTemplateIds: number[];
  onGenerate: () => void;
  onBack: () => void;
  generating: boolean;
  error?: string;
}

/** 生成前检查清单 —— 字段确认（confirmed）后显示，拆分“确认”与“生成”两步。 */
const GenerateReadyPanel: React.FC<Props> = ({
  formFields,
  materials,
  selectedTemplateIds,
  onGenerate,
  onBack,
  generating,
  error,
}) => {
  const missingRequired = formFields.filter((f) => f.required && !(f.value || '').trim());
  const conflicts = formFields.filter((f) => f.status === 'conflict');
  const lowConf = formFields.filter((f) => f.status === 'low_confidence');
  const hasTemplate = selectedTemplateIds.length > 0;

  const checks = [
    {
      ok: missingRequired.length === 0,
      label: missingRequired.length ? `还有 ${missingRequired.length} 个必填项未填写` : '必填字段已填写',
    },
    { ok: conflicts.length === 0, label: conflicts.length ? `存在 ${conflicts.length} 个冲突字段` : '无冲突字段' },
    {
      ok: hasTemplate,
      label: hasTemplate ? `已选择模板 ${selectedTemplateIds.length} 个` : '未选择模板（将无法生成 Word）',
    },
    { ok: materials.length > 0, label: materials.length ? `已上传材料 ${materials.length} 份` : '尚未上传材料' },
  ];
  const canGenerate = missingRequired.length === 0 && hasTemplate && materials.length > 0;

  return (
    <div className="rb-panel">
      <h3 className="rb-panel__title">
        <FileCheck size={18} /> 生成前检查
      </h3>
      <p className="rb-panel__desc">确认信息无误后，我将生成报销申请单与材料包。</p>

      {error && <div className="rb-error-box">{error}</div>}

      <ul className="rb-checklist">
        {checks.map((c, i) => (
          <li key={i} className={`rb-checklist__item ${c.ok ? '' : 'rb-checklist__item--warn'}`}>
            {c.ok ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />} {c.label}
          </li>
        ))}
        {lowConf.length > 0 && (
          <li className="rb-checklist__item rb-checklist__item--warn">
            <AlertTriangle size={16} /> 有 {lowConf.length} 个低置信度字段（可继续生成，建议核对）
          </li>
        )}
      </ul>

      <div className="rb-action-row">
        <span className="rb-action-row__hint">
          {canGenerate ? '可生成报销单与材料包' : '请先处理上方未通过项'}
        </span>
        <button className="rb-btn-ghost" onClick={onBack} disabled={generating}>
          <ArrowLeft size={14} style={{ verticalAlign: 'middle', marginRight: 4 }} /> 返回修改
        </button>
        <button onClick={onGenerate} disabled={!canGenerate || generating}>
          {generating ? (
            <>
              <Loader2 className="rb-spin" size={14} style={{ verticalAlign: 'middle', marginRight: 4 }} /> 生成中…
            </>
          ) : (
            '生成报销材料包'
          )}
        </button>
      </div>
    </div>
  );
};

export default GenerateReadyPanel;
