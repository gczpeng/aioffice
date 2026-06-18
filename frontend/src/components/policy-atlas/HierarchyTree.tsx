import { useState } from 'react';
import { ChevronRight, ChevronDown } from 'lucide-react';
import type { Hierarchy, HierarchyNode, PolicyLevel } from '../../types/policyAtlas';

interface Props {
  hierarchy: Hierarchy;
  onSelect: (id: string) => void;
  selectedId?: string | null;
}

const levelColor = (level: string, levels: PolicyLevel[]) =>
  levels.find(l => l.key === level)?.color || '#94a3b8';

const TreeNode: React.FC<{
  node: HierarchyNode;
  levels: PolicyLevel[];
  depth: number;
  onSelect: (id: string) => void;
  selectedId?: string | null;
}> = ({ node, levels, depth, onSelect, selectedId }) => {
  const [open, setOpen] = useState(depth < 2);
  const hasChildren = node.children && node.children.length > 0;

  return (
    <div className="pa-tree-node">
      <div
        className={`pa-tree-row ${selectedId === node.id ? 'pa-tree-row--active' : ''}`}
        onClick={() => onSelect(node.id)}
      >
        <span className="pa-tree-toggle" onClick={(e) => { e.stopPropagation(); setOpen(!open); }}>
          {hasChildren ? (open ? <ChevronDown size={13} /> : <ChevronRight size={13} />) : ''}
        </span>
        <span
          className="pa-tag pa-tag--dot"
          style={{ background: `${levelColor(node.level, levels)}1a`, color: levelColor(node.level, levels) }}
        >
          {node.levelLabel}
        </span>
        <span className="pa-tree-code">{node.code}</span>
        <span className="pa-tree-title">{node.title}</span>
        {node.department && (
          <span style={{ fontSize: 'var(--fs-caption)', color: 'var(--color-text-disabled)' }}>{node.department}</span>
        )}
      </div>
      {hasChildren && open && (
        <div className="pa-tree-children">
          {node.children!.map(c => (
            <TreeNode key={c.id} node={c} levels={levels} depth={depth + 1} onSelect={onSelect} selectedId={selectedId} />
          ))}
        </div>
      )}
    </div>
  );
};

const HierarchyTree: React.FC<Props> = ({ hierarchy, onSelect, selectedId }) => {
  return (
    <div className="pa-card" style={{ maxHeight: '100%', overflow: 'auto' }}>
      <h4 className="pa-card__title">制度体系树（效力层级：{hierarchy.levels.map(l => l.label).join(' → ')}）</h4>
      <div className="pa-tree">
        {hierarchy.tree.length === 0 && <div className="pa-empty">暂无数据</div>}
        {hierarchy.tree.map(node => (
          <TreeNode
            key={node.id}
            node={node}
            levels={hierarchy.levels}
            depth={0}
            onSelect={onSelect}
            selectedId={selectedId}
          />
        ))}
      </div>
    </div>
  );
};

export default HierarchyTree;
