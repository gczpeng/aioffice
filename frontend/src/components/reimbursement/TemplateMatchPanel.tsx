import { FileText, Check, ArrowRight } from 'lucide-react';
import type { ReimbursementScenarioType, Template } from '../../types/reimbursement';
import { SCENARIO_LABELS } from '../../types/reimbursement';

interface Props {
  scenarioType: ReimbursementScenarioType;
  onScenarioChange: (s: ReimbursementScenarioType) => void;
  templates: Template[];
  selectedIds: number[];
  onToggle: (id: number) => void;
  loadingTemplates: boolean;
  onNext: () => void;
  error?: string;
}

const SCENARIOS: ReimbursementScenarioType[] = ['travel', 'reception', 'office_purchase', 'other'];

const TemplateMatchPanel: React.FC<Props> = ({
  scenarioType,
  onScenarioChange,
  templates,
  selectedIds,
  onToggle,
  loadingTemplates,
  onNext,
  error,
}) => (
  <div className="rb-panel">
    <h3 className="rb-panel__title">
      <FileText size={18} /> 选择报销类型与模板
    </h3>
    <p className="rb-panel__desc">选择报销场景，系统会匹配可用模板。可勾选多份模板一并生成。</p>

    {error && <div className="rb-error-box">{error}</div>}

    <div className="rb-scenario-row">
      {SCENARIOS.map((s) => (
        <button
          key={s}
          className={`rb-scenario-chip ${scenarioType === s ? 'rb-scenario-chip--active' : ''}`}
          onClick={() => onScenarioChange(s)}
        >
          {SCENARIO_LABELS[s]}
        </button>
      ))}
    </div>

    {loadingTemplates ? (
      <div className="rb-empty">正在加载模板…</div>
    ) : templates.length === 0 ? (
      <div className="rb-empty">
        当前场景暂无可用模板。
        <br />
        请先到「模板中心」上传对应场景的 Word 模板。
      </div>
    ) : (
      <div className="rb-template-grid">
        {templates.map((t) => {
          const active = selectedIds.includes(t.id);
          return (
            <div
              key={t.id}
              className={`rb-template-card ${active ? 'rb-template-card--active' : ''}`}
              onClick={() => onToggle(t.id)}
            >
              {active && <Check className="rb-template-card__check" size={16} />}
              <div className="rb-template-card__name">{t.name}</div>
              {t.description && <div className="rb-template-card__desc">{t.description}</div>}
            </div>
          );
        })}
      </div>
    )}

    <div className="rb-action-row">
      <span className="rb-action-row__hint">
        {selectedIds.length > 0 ? `已选 ${selectedIds.length} 个模板` : '请至少选择一个模板'}
      </span>
      <button onClick={onNext} disabled={selectedIds.length === 0 || loadingTemplates}>
        下一步：上传材料 <ArrowRight size={16} style={{ marginLeft: 4, verticalAlign: 'middle' }} />
      </button>
    </div>
  </div>
);

export default TemplateMatchPanel;
