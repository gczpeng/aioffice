import type { FieldStatus } from '../../types/reimbursement';
import { FIELD_STATUS_LABELS } from '../../types/reimbursement';

interface Props {
  status: FieldStatus;
}

/** 字段状态标签 —— 8 态各有配色与文案（配色见 reimbursement.css .rb-tag--*）。 */
const FieldStatusTag: React.FC<Props> = ({ status }) => (
  <span className={`rb-tag rb-tag--${status}`}>{FIELD_STATUS_LABELS[status]}</span>
);

export default FieldStatusTag;
