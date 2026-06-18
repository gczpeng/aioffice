import type { Lifecycle, Policy } from '../../types/policyAtlas';

interface Props {
  lifecycle: Lifecycle;
  highlightIds: Set<string>;
  onSelectPolicy: (id: string) => void;
}

const LifecycleKanban: React.FC<Props> = ({ lifecycle, highlightIds, onSelectPolicy }) => {
  return (
    <div className="pa-kanban">
      {lifecycle.statuses.map(s => {
        const items: Policy[] = lifecycle.groups[s.key] || [];
        return (
          <div className="pa-kanban__col" key={s.key}>
            <div className="pa-kanban__head">
              <span className="pa-kanban__title">
                <span style={{ width: 9, height: 9, borderRadius: 2, background: s.color }} />
                {s.label}
              </span>
              <span className="pa-kanban__count">{items.length}</span>
            </div>
            <div className="pa-kanban__list">
              {items.length === 0 && <div style={{ fontSize: 'var(--fs-caption)', color: '#cbd5e1', padding: 8 }}>—</div>}
              {items.map(p => (
                <div
                  key={p.id}
                  className={`pa-kanban__card ${highlightIds.has(p.id) ? 'pa-kanban__card--hi' : ''}`}
                  style={{ borderLeftColor: s.color }}
                  onClick={() => onSelectPolicy(p.id)}
                  title={p.summary}
                >
                  <div className="pa-kanban__name">{p.title}</div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span className="pa-kanban__code">{p.code}</span>
                    <span style={{ fontSize: 10, color: 'var(--color-text-disabled)' }}>{p.effectiveDate || '-'}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
};

export default LifecycleKanban;
