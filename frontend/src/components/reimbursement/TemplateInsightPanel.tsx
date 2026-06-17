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
  onProceed: () => void;
  error?: string;
}

const SCENARIOS: ReimbursementScenarioType[] = ['travel', 'reception', 'office_purchase', 'other'];

/**
 * 模板洞察面板（替代旧 TemplateMatchPanel）。
 * 文案从“选择报销类型与模板”改为“已识别场景 + 已匹配模板”，无模板时不卡死，可先上传材料整理字段。
 * 仅在手动进入（无 initialScenarioType）或用户点“调整模板”时作为主面板显示。
 */
const TemplateInsightPanel: React.FC<Props> = ({
  scenarioType,
  onScenarioChange,
  templates,
  selectedIds,
  onToggle,
  loadingTemplates,
  onProceed,
  error,
}) => (
  <div className="rb-panel">
    <h3 className="rb-panel__title">
      <FileText size={18} /> 报销场景与模板
    </h3>
    <p className="rb-panel__desc">已识别报销场景并匹配可用模板。可调整场景或模板，确认后即可上传材料。</p>

    {error && <div className="rb-error-box">{error}</div>}

    <div className="rb-insight-row">
      <span className="rb-insight-label">报销场景</span>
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
    </div>

    <div className="rb-insight-row">
      <span className="rb-insight-label">匹配模板</span>
      {loadingTemplates ? (
        <div className="rb-empty">正在加载模板…</div>
      ) : templates.length === 0 ? (
        <div className="rb-tip rb-tip--warn">
          当前场景暂无可用模板。你仍可先上传材料，我会先帮你识别并整理字段；生成正式文档前再到「模板中心」上传模板即可。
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
    </div>

    <div className="rb-action-row">
      <span className="rb-action-row__hint">
        {templates.length > 0
          ? `已选 ${selectedIds.length} / ${templates.length} 个模板`
          : '未匹配到模板，可先上传材料整理字段'}
      </span>
      <button onClick={onProceed} disabled={loadingTemplates}>
        上传材料 <ArrowRight size={16} style={{ marginLeft: 4, verticalAlign: 'middle' }} />
      </button>
    </div>
  </div>
);

export default TemplateInsightPanel;
