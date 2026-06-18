import { useState, useMemo } from 'react';
import type { ExpertGraph, NodeType, GraphNode } from '../../types/expert';
import { NODE_COLORS, NODE_LABELS, PERSON_FIELD_LABELS } from '../../types/expert';

interface Props {
  graph: ExpertGraph;
  selectedNodeId: string | null;
  onSelectNode: (id: string | null) => void;
}

const ExpertTable: React.FC<Props> = ({ graph, selectedNodeId, onSelectNode }) => {
  const [filterType, setFilterType] = useState<NodeType | 'all'>('person');
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    let nodes = graph.nodes;
    if (filterType !== 'all') {
      nodes = nodes.filter(n => n.type === filterType);
    }
    if (search) {
      const q = search.toLowerCase();
      nodes = nodes.filter(n =>
        n.label.toLowerCase().includes(q) ||
        JSON.stringify(n.properties).toLowerCase().includes(q)
      );
    }
    return nodes;
  }, [graph.nodes, filterType, search]);

  const getConnectedLabel = (nodeId: string, edgeType: string) => {
    const edge = graph.edges.find(e =>
      (e.source_id === nodeId && e.type === edgeType) ||
      (e.target_id === nodeId && e.type === edgeType)
    );
    if (!edge) return '-';
    const connectedId = edge.source_id === nodeId ? edge.target_id : edge.source_id;
    const connected = graph.nodes.find(n => n.id === connectedId);
    return connected?.label || '-';
  };

  const columns = useMemo(() => {
    if (filterType === 'person' || filterType === 'all') {
      return [
        { key: 'label', header: '姓名' },
        { key: 'title', header: '职务', prop: true },
        { key: 'techDomain', header: '技术领域', prop: true },
        { key: 'org', header: '单位', edge: 'BELONGS_TO' },
        { key: 'skills', header: '技能', edge: 'HAS_SKILL', multi: true },
        { key: 'researchFocus', header: '研究方向', prop: true },
      ];
    }
    return [
      { key: 'label', header: '名称' },
      { key: 'type', header: '类型' },
    ];
  }, [filterType]);

  return (
    <div className="ed-table-container">
      <div style={{ padding: '10px 14px', display: 'flex', gap: 8, borderBottom: '1px solid var(--color-border)' }}>
        <input
          className="ed-form-input"
          placeholder="搜索..."
          value={search}
          onChange={e => setSearch(e.target.value)}
          style={{ width: 200, fontSize: 'var(--fs-xs)' }}
        />
        <select
          className="ed-form-input"
          value={filterType}
          onChange={e => setFilterType(e.target.value as NodeType | 'all')}
          style={{ width: 120, fontSize: 'var(--fs-xs)' }}
        >
          <option value="all">全部类型</option>
          {(Object.keys(NODE_LABELS) as NodeType[]).map(t => (
            <option key={t} value={t}>{NODE_LABELS[t]}</option>
          ))}
        </select>
        <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--color-text-muted)', lineHeight: '32px' }}>
          共 {filtered.length} 条
        </span>
      </div>

      <table className="ed-table">
        <thead>
          <tr>
            <th style={{ width: 40 }}></th>
            {columns.map(col => (
              <th key={col.key}>{col.header}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {filtered.map(node => (
            <tr
              key={node.id}
              className={node.id === selectedNodeId ? 'selected' : ''}
              onClick={() => onSelectNode(node.id === selectedNodeId ? null : node.id)}
              style={{ cursor: 'pointer' }}
            >
              <td>
                <span
                  className="ed-table-type-badge"
                  style={{ background: NODE_COLORS[node.type] }}
                >
                  {NODE_LABELS[node.type]}
                </span>
              </td>
              {columns.map(col => {
                if (col.key === 'label') {
                  return <td key={col.key}>{node.label}</td>;
                }
                if ((col as any).prop) {
                  return <td key={col.key}>{node.properties[col.key] || '-'}</td>;
                }
                if ((col as any).edge) {
                  if ((col as any).multi) {
                    const skills = graph.edges
                      .filter(e => e.source_id === node.id && e.type === (col as any).edge)
                      .map(e => graph.nodes.find(n => n.id === e.target_id)?.label)
                      .filter(Boolean);
                    return <td key={col.key}>{skills.join(', ') || '-'}</td>;
                  }
                  return <td key={col.key}>{getConnectedLabel(node.id, (col as any).edge)}</td>;
                }
                if (col.key === 'type') {
                  return <td key={col.key}>{NODE_LABELS[node.type]}</td>;
                }
                return <td key={col.key}>-</td>;
              })}
            </tr>
          ))}
          {filtered.length === 0 && (
            <tr>
              <td colSpan={columns.length + 1} style={{ textAlign: 'center', padding: 32, color: 'var(--color-text-disabled)' }}>
                暂无数据
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
};

export default ExpertTable;
