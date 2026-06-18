import { useState, useCallback, useRef, useEffect } from 'react';
import { ChevronLeft, Network, List, Plus, BarChart3 } from 'lucide-react';
import { useExpertGraph } from '../../hooks/useExpertGraph';
import { useExpertChat } from '../../hooks/useExpertChat';
import type { ExpertViewMode } from '../../types/expert';
import ExpertGraphView from './ExpertGraphView';
import ExpertTable from './ExpertTable';
import ExpertProfileDetail from './ExpertProfileDetail';
import ExpertAIPanel from './ExpertAIPanel';
import ExpertEntryModal from './ExpertEntryModal';
import ExpertCharts from './ExpertCharts';
import '../../styles/expert.css';

interface Props {
  onBack: () => void;
}

const ExpertDBWorkspace: React.FC<Props> = ({ onBack }) => {
  const expertGraph = useExpertGraph();
  const expertChat = useExpertChat();
  const [viewMode, setViewMode] = useState<ExpertViewMode>('graph');
  const [showEntryModal, setShowEntryModal] = useState(false);
  const [showCharts, setShowCharts] = useState(false);
  const [highlightedNodeIds, setHighlightedNodeIds] = useState<Set<string>>(new Set());
  const [rightPaneWidth, setRightPaneWidth] = useState(450);
  const [isResizing, setIsResizing] = useState(false);
  const isResizingRef = useRef(false);

  const startResizing = useCallback((e: React.MouseEvent) => {
    isResizingRef.current = true;
    setIsResizing(true);
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
  }, []);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isResizingRef.current) return;
      const newWidth = window.innerWidth - e.clientX;
      if (newWidth > 300 && newWidth < window.innerWidth * 0.75) {
        setRightPaneWidth(newWidth);
      }
    };
    const handleMouseUp = () => {
      isResizingRef.current = false;
      setIsResizing(false);
      document.body.style.cursor = 'default';
      document.body.style.userSelect = 'auto';
    };
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, []);

  return (
    <div className="ed-page" style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <div className="ed-topbar">
        <div className="ed-topbar__left">
          <button className="ed-topbar__back" onClick={onBack}>
            <ChevronLeft size={18} /> 返回
          </button>
          <span className="ed-topbar__title">专家库管理</span>
        </div>
        <div className="ed-topbar__right">
          <button
            className={`ed-topbar__view-btn ${viewMode === 'graph' ? 'ed-topbar__view-btn--active' : ''}`}
            onClick={() => setViewMode('graph')}
          >
            <Network size={14} /> 图视图
          </button>
          <button
            className={`ed-topbar__view-btn ${viewMode === 'table' ? 'ed-topbar__view-btn--active' : ''}`}
            onClick={() => setViewMode('table')}
          >
            <List size={14} /> 表视图
          </button>
          <button className="ed-topbar__action-btn" onClick={() => setShowEntryModal(true)}>
            <Plus size={14} /> 添加专家
          </button>
        </div>
      </div>

      <div className="ed-stats-bar">
        <div>总人数: <span>{expertGraph.stats.nodes_by_type?.person || 0}</span></div>
        <div>技能: <span>{expertGraph.stats.nodes_by_type?.skill || 0}</span></div>
        <div>机构: <span>{expertGraph.stats.nodes_by_type?.org || 0}</span></div>
        <div>关系: <span>{expertGraph.stats.total_edges || 0}</span></div>
        <button
          className={`ed-topbar__view-btn ${showCharts ? 'ed-topbar__view-btn--active' : ''}`}
          style={{ marginLeft: 'auto', fontSize: 'var(--fs-xs)', padding: '3px 10px', borderRadius: 4 }}
          onClick={() => setShowCharts(prev => !prev)}
        >
          <BarChart3 size={13} /> 图表
        </button>
      </div>

      {showCharts && <ExpertCharts stats={expertGraph.stats} />}

      <div className="ed-container">
        <div className="ed-main-pane">
          {expertGraph.loading ? (
            <div className="ed-loading">加载中...</div>
          ) : viewMode === 'graph' ? (
            <ExpertGraphView
              graph={expertGraph.graph}
              selectedNodeId={expertGraph.selectedNodeId}
              onSelectNode={expertGraph.setSelectedNodeId}
              getNeighborIds={expertGraph.getNeighborIds}
              highlightedNodeIds={highlightedNodeIds}
            />
          ) : (
            <ExpertTable
              graph={expertGraph.graph}
              selectedNodeId={expertGraph.selectedNodeId}
              onSelectNode={expertGraph.setSelectedNodeId}
            />
          )}
          {expertGraph.selectedNode && (
            <ExpertProfileDetail
              node={expertGraph.selectedNode}
              edges={expertGraph.selectedNodeEdges}
              graph={expertGraph.graph}
              onClose={() => expertGraph.setSelectedNodeId(null)}
              onDelete={expertGraph.deleteNode}
              onUpdate={expertGraph.updateNode}
            />
          )}
        </div>

        <div
          className={`ed-divider ${isResizing ? 'ed-divider--active' : ''}`}
          onMouseDown={startResizing}
        />

        <div className="ed-ai-pane" style={{ width: rightPaneWidth }}>
          <ExpertAIPanel {...expertChat} />
        </div>
      </div>

      {showEntryModal && (
        <ExpertEntryModal
          onClose={() => setShowEntryModal(false)}
          onCreateNode={expertGraph.createNode}
          onCreateEdge={expertGraph.createEdge}
          onImport={expertGraph.importXlsx}
        />
      )}
    </div>
  );
};

export default ExpertDBWorkspace;
