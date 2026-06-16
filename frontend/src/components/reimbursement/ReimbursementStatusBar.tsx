import { Fragment } from 'react';
import { Check } from 'lucide-react';
import type { ReimbursementStage } from '../../types/reimbursement';
import { STAGE_FLOW, STAGE_LABELS, stageFlowIndex } from '../../types/reimbursement';

interface Props {
  stage: ReimbursementStage;
}

/** 主流程进度条 —— 把任意 stage 归并到 5 个主阶段并定位当前进度。 */
const ReimbursementStatusBar: React.FC<Props> = ({ stage }) => {
  const current = stageFlowIndex(stage);
  return (
    <div className="rb-statusbar">
      {STAGE_FLOW.map((s, i) => (
        <Fragment key={s}>
          <div
            className={`rb-statusbar__step ${i < current ? 'rb-statusbar__step--done' : ''} ${
              i === current ? 'rb-statusbar__step--active' : ''
            }`}
          >
            <span className="rb-statusbar__dot">{i < current ? <Check size={14} /> : i + 1}</span>
            <span>{STAGE_LABELS[s]}</span>
          </div>
          {i < STAGE_FLOW.length - 1 && (
            <div className={`rb-statusbar__line ${i < current ? 'rb-statusbar__line--done' : ''}`} />
          )}
        </Fragment>
      ))}
    </div>
  );
};

export default ReimbursementStatusBar;
