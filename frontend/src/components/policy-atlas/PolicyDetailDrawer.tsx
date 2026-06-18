import { useState, useEffect } from 'react';
import { X, ExternalLink } from 'lucide-react';
import { policyAtlasApi } from '../../api/policyAtlasApi';
import type { Policy, PolicyConstants } from '../../types/policyAtlas';

interface Props {
  policyId: string | null;
  constants: PolicyConstants | null;
  onClose: () => void;
  onSelectPolicy: (id: string) => void;
}

const PolicyDetailDrawer: React.FC<Props> = ({ policyId, constants, onClose, onSelectPolicy }) => {
  const [policy, setPolicy] = useState<Policy | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!policyId) { setPolicy(null); return; }
    setLoading(true);
    policyAtlasApi.policy(policyId)
      .then(setPolicy)
      .catch(() => setPolicy(null))
      .finally(() => setLoading(false));
  }, [policyId]);

  if (!policyId) return null;

  const levelColor = constants?.levels.find(l => l.key === policy?.level)?.color || '#94a3b8';
  const statusColor = constants?.statuses.find(s => s.key === policy?.status)?.color || '#94a3b8';

  const relTypeName = (t: string) =>
    constants?.relationTypes.find(r => r.key === t)?.label || t;

  return (
    <div className="pa-detail" onClick={onClose}>
      <div className="pa-detail__panel" onClick={e => e.stopPropagation()}>
        {loading && <div className="pa-loading">加载中…</div>}
        {!loading && policy && (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 }}>
              <div>
                <div style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-text-disabled)', fontFamily: 'monospace', marginBottom: 4 }}>{policy.code}</div>
                <h3 style={{ margin: 0, fontSize: 17, color: 'var(--color-text-primary)' }}>{policy.title}</h3>
              </div>
              <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-text-disabled)' }}><X size={18} /></button>
            </div>

            <div style={{ display: 'flex', gap: 6, marginBottom: 16, flexWrap: 'wrap' }}>
              <span className="pa-tag" style={{ background: `${levelColor}1a`, color: levelColor }}>{policy.levelLabel}</span>
              <span className="pa-tag" style={{ background: `${statusColor}1a`, color: statusColor }}>{policy.statusLabel}</span>
              <span className="pa-tag" style={{ background: 'var(--color-primary-soft)', color: 'var(--color-primary)' }}>{policy.category}</span>
              <span className="pa-tag" style={{ background: 'var(--color-bg-subtle)', color: 'var(--color-text-secondary)' }}>{policy.department || '-'}</span>
            </div>

            <div className="pa-detail__row"><span className="pa-detail__k">版本</span><span className="pa-detail__v">{policy.version || '-'}</span></div>
            <div className="pa-detail__row"><span className="pa-detail__k">生效日期</span><span className="pa-detail__v">{policy.effectiveDate || '-'}</span></div>
            <div className="pa-detail__row"><span className="pa-detail__k">失效日期</span><span className="pa-detail__v">{policy.expireDate || '长期有效'}</span></div>
            {policy.keywords?.length > 0 && (
              <div className="pa-detail__row"><span className="pa-detail__k">关键词</span>
                <span className="pa-detail__v">{policy.keywords.map(k => <span key={k} className="pa-tag" style={{ background: 'var(--color-bg-app)', color: 'var(--color-text-muted)', marginRight: 4 }}>{k}</span>)}</span>
              </div>
            )}
            {policy.summary && (
              <div className="pa-detail__row"><span className="pa-detail__k">摘要</span><span className="pa-detail__v" style={{ lineHeight: 1.7 }}>{policy.summary}</span></div>
            )}

            {policy.relations && policy.relations.length > 0 && (
              <div style={{ marginTop: 16 }}>
                <h4 className="pa-card__title">制度关系（{policy.relations.length}）</h4>
                {policy.relations.map(r => {
                  const otherId = r.source === policy.id ? r.target : r.source;
                  const isConflict = r.type === 'conflict';
                  return (
                    <div key={r.id} style={{
                      display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px', marginBottom: 6,
                      background: isConflict ? '#fef2f2' : 'var(--color-bg-app)', borderRadius: 8, fontSize: 'var(--fs-xs)',
                    }}>
                      <span className="pa-tag" style={{
                        background: isConflict ? 'var(--color-danger)' : 'var(--color-border)', color: isConflict ? 'var(--color-text-inverse)' : 'var(--color-text-secondary)',
                      }}>{relTypeName(r.type)}</span>
                      <button onClick={() => onSelectPolicy(otherId)}
                        style={{ flex: 1, textAlign: 'left', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-primary)', fontSize: 'var(--fs-xs)', display: 'flex', alignItems: 'center', gap: 4 }}>
                        跳转 <ExternalLink size={11} />
                      </button>
                      {r.note && <span style={{ color: 'var(--color-text-muted)', fontSize: 'var(--fs-caption)', flex: 2 }}>{r.note}</span>}
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default PolicyDetailDrawer;
