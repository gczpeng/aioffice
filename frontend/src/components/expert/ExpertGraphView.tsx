import { useRef, useCallback, useMemo, useState } from 'react';
import ForceGraph2D from 'react-force-graph-2d';
import type { ExpertGraph, NodeType } from '../../types/expert';
import { NODE_COLORS, NODE_LABELS, EDGE_COLORS } from '../../types/expert';

interface Props {
  graph: ExpertGraph;
  selectedNodeId: string | null;
  onSelectNode: (id: string | null) => void;
  getNeighborIds: (id: string) => Set<string>;
  highlightedNodeIds?: Set<string>;
}

interface FGNode {
  id: string;
  label: string;
  type: NodeType;
  val: number;
  // react-force-graph-2d 的 force 引擎在运行时注入坐标（库类型未含），声明为可选以通过 tsc。
  x?: number;
  y?: number;
}

interface FGLink {
  source: any;
  target: any;
  type: string;
}

const NODE_SIZE: Record<NodeType, number> = {
  person: 8,
  skill: 5,
  org: 6,
  project: 6,
  education: 5,
};

const ExpertGraphView: React.FC<Props> = ({ graph, selectedNodeId, onSelectNode, getNeighborIds, highlightedNodeIds }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [hoverNode, setHoverNode] = useState<string | null>(null);
  const [filterType, setFilterType] = useState<NodeType | 'all'>('all');

  const fgData = useMemo(() => {
    const filteredNodes = filterType === 'all'
      ? graph.nodes
      : graph.nodes.filter(n => n.type === filterType);
    const nodeIds = new Set(filteredNodes.map(n => n.id));

    const nodes: FGNode[] = filteredNodes.map(n => ({
      id: n.id,
      label: n.label,
      type: n.type,
      val: NODE_SIZE[n.type],
    }));

    const links: FGLink[] = graph.edges
      .filter(e => nodeIds.has(e.source_id) && nodeIds.has(e.target_id))
      .map(e => ({
        source: e.source_id,
        target: e.target_id,
        type: e.type,
      }));

    return { nodes, links };
  }, [graph, filterType]);

  const highlightedNodes = useMemo(() => {
    // AI-highlighted nodes take priority
    if (highlightedNodeIds && highlightedNodeIds.size > 0) return highlightedNodeIds;
    if (!hoverNode && !selectedNodeId) return new Set<string>();
    const focusId = hoverNode || selectedNodeId;
    if (!focusId) return new Set<string>();
    const neighbors = getNeighborIds(focusId);
    neighbors.add(focusId);
    return neighbors;
  }, [hoverNode, selectedNodeId, getNeighborIds, highlightedNodeIds]);

  const nodeCanvasObject = useCallback((node: FGNode, ctx: CanvasRenderingContext2D, globalScale: number) => {
    const label = node.label;
    const fontSize = Math.max(10 / globalScale, 2);
    const isHighlighted = highlightedNodes.size === 0 || highlightedNodes.has(node.id);
    const isSelected = node.id === selectedNodeId;
    const alpha = isHighlighted ? 1 : 0.15;
    const color = NODE_COLORS[node.type];

    ctx.globalAlpha = alpha;

    // Draw shape based on type
    if (node.type === 'person') {
      ctx.beginPath();
      ctx.arc(node.x!, node.y!, node.val!, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      if (isSelected) {
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 2 / globalScale;
        ctx.stroke();
      }
    } else if (node.type === 'skill') {
      // Diamond
      const s = node.val!;
      ctx.beginPath();
      ctx.moveTo(node.x!, node.y! - s);
      ctx.lineTo(node.x! + s, node.y!);
      ctx.lineTo(node.x!, node.y! + s);
      ctx.lineTo(node.x! - s, node.y!);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
    } else if (node.type === 'org') {
      // Rounded rect
      const w = node.val! * 2.2;
      const h = node.val! * 1.2;
      const r = 2 / globalScale;
      ctx.beginPath();
      ctx.roundRect(node.x! - w / 2, node.y! - h / 2, w, h, r);
      ctx.fillStyle = color;
      ctx.fill();
    } else {
      // Square for education, hexagon for project
      const s = node.val!;
      if (node.type === 'project') {
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const angle = (Math.PI / 3) * i - Math.PI / 6;
          const px = node.x! + s * Math.cos(angle);
          const py = node.y! + s * Math.sin(angle);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fillStyle = color;
        ctx.fill();
      } else {
        ctx.fillStyle = color;
        ctx.fillRect(node.x! - s, node.y! - s, s * 2, s * 2);
      }
    }

    // Label
    if (isHighlighted && globalScale > 0.8) {
      ctx.font = `${fontSize}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#1e293b';
      ctx.fillText(label, node.x!, node.y! + node.val! + 2);
    }

    ctx.globalAlpha = 1;
  }, [highlightedNodes, selectedNodeId]);

  const linkColor = useCallback((link: FGLink) => {
    return EDGE_COLORS[link.type] || '#cbd5e1';
  }, []);

  const linkWidth = useCallback((link: FGLink) => {
    return link.type === 'BELONGS_TO' ? 1.5 : 0.5;
  }, []);

  const linkLineDash = useCallback((link: FGLink) => {
    if (link.type === 'BELONGS_TO') return [4, 2];
    if (link.type === 'EDUCATED_AT') return [2, 2];
    if (link.type === 'WORKED_ON') return [6, 3];
    return null;
  }, []);

  return (
    <div className="ed-graph-container" ref={containerRef}>
      <div className="ed-graph-toolbar">
        {(['all', 'person', 'skill', 'org', 'project', 'education'] as const).map(t => (
          <button
            key={t}
            className={filterType === t ? 'active' : ''}
            onClick={() => setFilterType(t)}
          >
            {t === 'all' ? '全部' : NODE_LABELS[t]}
          </button>
        ))}
      </div>

      <ForceGraph2D
        graphData={fgData}
        nodeId="id"
        nodeVal="val"
        nodeLabel="label"
        linkSource="source"
        linkTarget="target"
        nodeCanvasObject={nodeCanvasObject}
        linkColor={linkColor as any}
        linkWidth={linkWidth as any}
        linkLineDash={linkLineDash as any}
        linkDirectionalArrowLength={3}
        linkDirectionalArrowRelPos={1}
        onNodeClick={(node: any) => onSelectNode(node.id)}
        onNodeHover={(node: any) => setHoverNode(node?.id || null)}
        onBackgroundClick={() => onSelectNode(null)}
        cooldownTicks={100}
        enableNodeDrag={true}
        backgroundColor="#ffffff"
      />

      <div className="ed-graph-legend">
        {(Object.entries(NODE_COLORS) as [NodeType, string][]).map(([type, color]) => (
          <div className="ed-graph-legend-item" key={type}>
            <div className="ed-graph-legend-dot" style={{ background: color }} />
            <span>{NODE_LABELS[type]}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

export default ExpertGraphView;
