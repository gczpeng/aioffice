import { Check, AlertTriangle, Circle } from 'lucide-react';
import type { ReimbursementStage } from '../../types/reimbursement';
import { stageFlowIndex } from '../../types/reimbursement';

interface Props {
  stage: ReimbursementStage;
  scenarioLabel: string;
  templatesCount: number;
  materialsCount: number;
  autoFilledCount: number;
  attentionCount: number;
}

type ItemState = '' | 'done' | 'warn';

/**
 * AI 状态摘要（取代旧的 5 步编号进度条）。
 * 用语义化的“场景识别 / 模板匹配 / 材料识别 / 字段填充 / 待处理”呈现当前进度，不带步骤编号。
 */
const ReimbursementAiProgress: React.FC<Props> = ({
  stage,
  scenarioLabel,
  templatesCount,
  materialsCount,
  autoFilledCount,
  attentionCount,
}) => {
  const fieldReached = stageFlowIndex(stage) >= stageFlowIndex('field_preview');

  const items: { label: string; state: ItemState }[] = [
    { label: `场景识别：${scenarioLabel}`, state: 'done' },
    {
      label: templatesCount > 0 ? `模板匹配：已匹配 ${templatesCount} 个` : '模板匹配：未匹配到模板',
      state: templatesCount > 0 ? 'done' : 'warn',
    },
    {
      label:
        materialsCount > 0
          ? `材料识别：已识别 ${materialsCount} 份`
          : fieldReached
            ? '材料识别：未上传'
            : '材料识别：待上传',
      state: materialsCount > 0 ? 'done' : fieldReached ? 'warn' : '',
    },
    {
      label: fieldReached ? `字段自动填写：${autoFilledCount} 项` : '字段自动填写：待识别',
      state: fieldReached ? 'done' : '',
    },
    {
      label: attentionCount > 0 ? `待处理：${attentionCount} 项` : '待处理：无',
      state: attentionCount > 0 ? 'warn' : 'done',
    },
  ];

  return (
    <div className="rb-ai-summary">
      <div className="rb-ai-summary__title">AI 处理状态</div>
      {items.map((it, i) => (
        <div key={i} className={`rb-ai-summary__item rb-ai-summary__item--${it.state}`}>
          {it.state === 'done' ? (
            <Check size={14} />
          ) : it.state === 'warn' ? (
            <AlertTriangle size={14} />
          ) : (
            <Circle size={12} />
          )}
          {it.label}
        </div>
      ))}
    </div>
  );
};

export default ReimbursementAiProgress;
