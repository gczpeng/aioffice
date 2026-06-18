import { useState } from 'react';
import { X, Trash2, Save } from 'lucide-react';
import type { GraphNode, GraphEdge, ExpertGraph, EdgeType } from '../../types/expert';
import { NODE_COLORS, NODE_LABELS, PERSON_FIELD_LABELS, EDGE_COLORS } from '../../types/expert';

interface Props {
  node: GraphNode;
  edges: GraphEdge[];
  graph: ExpertGraph;
  onClose: () => void;
  onDelete: (id: string) => void;
  onUpdate: (id: string, label?: string, properties?: Record<string, any>) => void;
}

const EDGE_TYPE_LABELS: Record<string, string> = {
  HAS_SKILL: '技能',
  BELONGS_TO: '所属单位',
  WORKED_ON: '参与项目',
  EDUCATED_AT: '教育经历',
  COLLABORATED_WITH: '合作关系',
  RELATED_SKILL: '相关技能',
  PARTNER_ORG: '合作单位',
};

const ExpertProfileDetail: React.FC<Props> = ({ node, edges, graph, onClose, onDelete, onUpdate }) => {
  const [editing, setEditing] = useState(false);
  const [editLabel, setEditLabel] = useState(node.label);
  const [editProps, setEditProps] = useState<Record<string, any>>({ ...node.properties });

  const handleSave = () => {
    onUpdate(node.id, editLabel !== node.label ? editLabel : undefined, editProps);
    setEditing(false);
  };

  const getConnectedNode = (edge: GraphEdge) => {
    const connectedId = edge.source_id === node.id ? edge.target_id : edge.source_id;
    return graph.nodes.find(n => n.id === connectedId);
  };

  const displayFields = node.type === 'person'
    ? Object.entries(PERSON_FIELD_LABELS).filter(([key]) => editProps[key] || node.properties[key])
    : Object.entries(node.properties).filter(([_, v]) => v);

  return (
    <div className="ed-detail-panel">
      <div className="ed-detail-header">
        <h3>
          <span style={{
            display: 'inline-block',
            width: 12, height: 12,
            borderRadius: '50%',
            background: NODE_COLORS[node.type],
          }} />
          {editing ? (
            <input
              className="ed-form-input"
              value={editLabel}
              onChange={e => setEditLabel(e.target.value)}
              style={{ width: 150, fontSize: 'var(--fs-body-md)' }}
            />
          ) : (
            node.label
          )}
          <span style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-text-disabled)', fontWeight: 400 }}>
            {NODE_LABELS[node.type]}
          </span>
        </h3>
        <div style={{ display: 'flex', gap: 4 }}>
          {editing ? (
            <>
              <button className="ed-btn ed-btn-primary" onClick={handleSave} style={{ padding: '4px 12px', fontSize: 'var(--fs-xs)' }}>
                <Save size={12} /> 保存
              </button>
              <button className="ed-btn" onClick={() => setEditing(false)} style={{ padding: '4px 12px', fontSize: 'var(--fs-xs)' }}>
                取消
              </button>
            </>
          ) : (
            <>
              <button className="ed-btn" onClick={() => setEditing(true)} style={{ padding: '4px 12px', fontSize: 'var(--fs-xs)' }}>
                编辑
              </button>
              <button className="ed-btn ed-btn-danger" onClick={() => { if (confirm('确定删除此节点？')) onDelete(node.id); }} style={{ padding: '4px 8px' }}>
                <Trash2 size={12} />
              </button>
              <button className="ed-detail-close" onClick={onClose}>
                <X size={16} />
              </button>
            </>
          )}
        </div>
      </div>
      <div className="ed-detail-body">
        {editing ? (
          <div>
            {node.type === 'person' && Object.entries(PERSON_FIELD_LABELS).map(([key, label]) => (
              <div className="ed-form-group" key={key}>
                <label className="ed-form-label">{label}</label>
                <input
                  className="ed-form-input"
                  value={editProps[key] || ''}
                  onChange={e => setEditProps(prev => ({ ...prev, [key]: e.target.value }))}
                />
              </div>
            ))}
            {node.type !== 'person' && (
              <div className="ed-form-group">
                <label className="ed-form-label">备注</label>
                <textarea
                  className="ed-form-textarea"
                  value={editProps.note || ''}
                  onChange={e => setEditProps(prev => ({ ...prev, note: e.target.value }))}
                />
              </div>
            )}
          </div>
        ) : (
          <div>
            {displayFields.length > 0 ? displayFields.map(([key, value]) => (
              <div className="ed-detail-field" key={key}>
                <div className="ed-detail-label">
                  {node.type === 'person' ? PERSON_FIELD_LABELS[key] || key : key}
                </div>
                <div className="ed-detail-value">{String(value)}</div>
              </div>
            )) : (
              <div style={{ color: 'var(--color-text-disabled)', fontSize: 'var(--fs-body)' }}>暂无详细信息</div>
            )}
          </div>
        )}

        {edges.length > 0 && (
          <div className="ed-detail-edges">
            <div className="ed-detail-label" style={{ marginBottom: 6 }}>关联关系 ({edges.length})</div>
            {edges.map(edge => {
              const connected = getConnectedNode(edge);
              return (
                <div className="ed-detail-edge" key={edge.id}>
                  <span className="ed-detail-edge-type">{EDGE_TYPE_LABELS[edge.type] || edge.type}</span>
                  <span className="ed-detail-edge-label">{connected?.label || '-'}</span>
                  {connected && (
                    <span
                      style={{
                        display: 'inline-block', width: 8, height: 8,
                        borderRadius: '50%', background: NODE_COLORS[connected.type],
                        marginLeft: 4,
                      }}
                    />
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default ExpertProfileDetail;
