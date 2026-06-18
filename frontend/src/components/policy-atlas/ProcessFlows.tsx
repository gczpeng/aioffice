import { useEffect, useRef, useState } from 'react';
import mermaid from 'mermaid';
import { GitBranch } from 'lucide-react';
import type { PolicyProcess } from '../../types/policyAtlas';

mermaid.initialize({ startOnLoad: false, theme: 'default', securityLevel: 'loose', flowchart: { curve: 'basis' } });

interface Props {
  processes: PolicyProcess[];
  onSelectPolicy?: (id: string) => void;
}

/** 单个 mermaid 渲染器 */
const MermaidBlock: React.FC<{ def: string; id: string }> = ({ def, id }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { svg } = await mermaid.render(`pa-mermaid-${id}`, def);
        if (!cancelled && ref.current) {
          ref.current.innerHTML = svg;
          setErr(null);
        }
      } catch (e: any) {
        if (!cancelled) setErr(e?.message || '渲染失败');
      }
    })();
    return () => { cancelled = true; };
  }, [def, id]);

  if (err) return <div style={{ color: 'var(--color-danger)', fontSize: 'var(--fs-xs)', padding: 8 }}>流程图渲染失败：{err}</div>;
  return <div ref={ref} className="pa-flow__canvas" />;
};

const ProcessFlows: React.FC<Props> = ({ processes, onSelectPolicy }) => {
  if (!processes.length) {
    return <div className="pa-empty"><GitBranch size={36} style={{ marginBottom: 8, opacity: 0.4 }} />暂无业务流程</div>;
  }
  return (
    <div className="pa-flow-grid">
      {processes.map((p, i) => (
        <div className="pa-flow" key={p.id}>
          <div className="pa-flow__head">
            <span className="pa-flow__name">{p.name}</span>
            {p.policyId && (
              <button
                onClick={() => onSelectPolicy?.(p.policyId)}
                style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-primary)', background: 'none', border: 'none', cursor: 'pointer' }}
              >
                查看制度 →
              </button>
            )}
          </div>
          <div className="pa-flow__meta">
            {p.trigger && <span>触发：{p.trigger}</span>}
            {p.roles?.length > 0 && <span>　·　角色：{p.roles.join('、')}</span>}
          </div>
          <MermaidBlock def={p.mermaid} id={`${p.id || i}`} />
        </div>
      ))}
    </div>
  );
};

export default ProcessFlows;
