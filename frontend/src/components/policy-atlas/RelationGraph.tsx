import { useRef, useCallback, useMemo, useState, useEffect } from 'react';
import ForceGraph2D from 'react-force-graph-2d';
import { Network } from 'lucide-react';
import type { GraphData } from '../../types/policyAtlas';

interface Props {
  graph: GraphData;
  highlightIds: Set<string>;
  onSelectPolicy: (id: string) => void;
}

interface FGNode {
  id: string; label: string; category: string; level: string; status: string;
  department: string; code: string; val: number; x?: number; y?: number;
}
interface FGLink { source: any; target: any; type: string; note?: string; }

const RelationGraph: React.FC<Props> = ({ graph, highlightIds, onSelectPolicy }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 800, h: 600 });
  const [activeTypes, setActiveTypes] = useState<Set<string>>(
    new Set(graph.relationColors ? Object.keys(graph.relationColors) : []),
  );
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setSize({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);

  const fgData = useMemo(() => {
    const degree: Record<string, number> = {};
    const links: FGLink[] = graph.edges
      .filter(e => activeTypes.has(e.type))
      .map(e => {
        degree[e.source] = (degree[e.source] || 0) + 1;
        degree[e.target] = (degree[e.target] || 0) + 1;
        return { source: e.source, target: e.target, type: e.type, note: e.note };
      });
    const linkedIds = new Set([...links.map(l => l.source), ...links.map(l => l.target)]);
    // 包含被选中/悬停的孤立节点也显示
    const nodes: FGNode[] = graph.nodes.map(n => ({
      ...n,
      val: 4 + Math.min(degree[n.id] || 0, 6),
    })).filter(n => linkedIds.has(n.id));
    return { nodes, links };
  }, [graph, activeTypes]);

  const focusSet = useMemo(() => {
    if (highlightIds.size > 0) return highlightIds;
    if (!hoverId && !selected) return null;
    const focus = hoverId || selected!;
    const neighbors = new Set<string>([focus]);
    fgData.links.forEach(l => {
      const s = (l.source as any).id || l.source;
      const t = (l.target as any).id || l.target;
      if (s === focus) neighbors.add(t);
      if (t === focus) neighbors.add(s);
    });
    return neighbors;
  }, [hoverId, selected, highlightIds, fgData.links]);

  const colorFor = useCallback((n: FGNode) => {
    return graph.categoryColors?.[n.category] || graph.levelColors?.[n.level] || '#2563eb';
  }, [graph]);

  const nodeCanvasObject = useCallback((node: FGNode, ctx: CanvasRenderingContext2D, scale: number) => {
    const isHi = !focusSet || focusSet.has(node.id);
    const isSel = node.id === selected;
    ctx.globalAlpha = isHi ? 1 : 0.18;
    const r = node.val;
    // highlight 外圈光晕
    if (highlightIds.has(node.id)) {
      ctx.beginPath();
      ctx.arc(node.x!, node.y!, r + 4, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(234,88,12,.25)';
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(node.x!, node.y!, r, 0, Math.PI * 2);
    ctx.fillStyle = colorFor(node);
    ctx.fill();
    if (isSel) { ctx.strokeStyle = '#1e293b'; ctx.lineWidth = 2 / scale; ctx.stroke(); }
    // 标签
    if (isHi && scale > 0.7) {
      const fs = Math.max(10 / scale, 2.2);
      ctx.font = `${fs}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#1e293b';
      const label = node.label.length > 12 ? node.label.slice(0, 12) + '…' : node.label;
      ctx.fillText(label, node.x!, node.y! + r + 2);
    }
    ctx.globalAlpha = 1;
  }, [focusSet, selected, highlightIds, colorFor]);

  const linkColor = useCallback((link: FGLink) => {
    const c = graph.relationColors?.[link.type] || '#94a3b8';
    if (link.type === 'conflict') return '#dc2626';
    return c;
  }, [graph]);
  const linkWidth = useCallback((link: FGLink) => link.type === 'conflict' ? 2.2 : 1, []);
  const linkLineDash = useCallback((link: FGLink) => {
    if (link.type === 'reference') return [4, 3];
    if (link.type === 'detail') return [2, 2];
    return null as any;
  }, []);

  const relTypes = Object.keys(graph.relationColors || {});

  return (
    <div className="pa-graph-wrap" ref={containerRef}>
      <div className="pa-graph-toolbar">
        {relTypes.map(t => (
          <button
            key={t}
            className={activeTypes.has(t) ? 'active' : ''}
            style={!activeTypes.has(t) ? { opacity: 0.5 } : {}}
            onClick={() => {
              const next = new Set(activeTypes);
              next.has(t) ? next.delete(t) : next.add(t);
              setActiveTypes(next);
            }}
          >
            {t === 'conflict' ? '⚠ 矛盾' : t === 'parent' ? '上下位' : t === 'supersede' ? '替代' : t === 'reference' ? '引用' : t === 'detail' ? '细化' : t === 'synergy' ? '协同' : t}
          </button>
        ))}
      </div>

      {fgData.nodes.length === 0 ? (
        <div className="pa-empty" style={{ paddingTop: 120 }}>
          <Network size={36} style={{ marginBottom: 8, opacity: 0.4 }} />
          请至少勾选一种关系类型
        </div>
      ) : (
        <ForceGraph2D
          graphData={fgData}
          width={size.w}
          height={size.h}
          nodeId="id"
          nodeVal="val"
          linkSource="source"
          linkTarget="target"
          nodeCanvasObject={nodeCanvasObject}
          linkColor={linkColor as any}
          linkWidth={linkWidth as any}
          linkLineDash={linkLineDash as any}
          linkDirectionalArrowLength={3.5}
          linkDirectionalArrowRelPos={1}
          onNodeClick={(n: any) => { setSelected(n.id); onSelectPolicy(n.id); }}
          onNodeHover={(n: any) => setHoverId(n?.id || null)}
          onBackgroundClick={() => setSelected(null)}
          cooldownTicks={120}
          enableNodeDrag
          backgroundColor="#ffffff"
        />
      )}

      <div className="pa-graph-legend">
        <div style={{ fontWeight: 600, marginBottom: 2, color: 'var(--color-text-primary)' }}>领域配色</div>
        {Object.entries(graph.categoryColors || {}).slice(0, 8).map(([k, c]) => (
          <div className="pa-graph-legend-item" key={k}>
            <span className="pa-graph-legend-dot" style={{ background: c }} />{k}
          </div>
        ))}
      </div>
    </div>
  );
};

export default RelationGraph;
