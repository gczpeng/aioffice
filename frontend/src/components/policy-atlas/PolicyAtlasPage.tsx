import { useState, useCallback } from 'react';
import {
  ChevronLeft, LayoutDashboard, Network, Grid3x3, GitBranch, ListTree,
  CalendarClock, Brain, RefreshCw, Database,
} from 'lucide-react';
import '../../styles/policy-atlas.css';
import { usePolicyAtlas } from '../../hooks/usePolicyAtlas';
import { policyAtlasApi } from '../../api/policyAtlasApi';
import OverviewDashboard from './OverviewDashboard';
import HierarchyTree from './HierarchyTree';
import RelationGraph from './RelationGraph';
import CategoryMatrix from './CategoryMatrix';
import ProcessFlows from './ProcessFlows';
import LifecycleKanban from './LifecycleKanban';
import AnalysisPanel from './AnalysisPanel';
import PolicyDetailDrawer from './PolicyDetailDrawer';

type View = 'overview' | 'hierarchy' | 'graph' | 'matrix' | 'processes' | 'lifecycle';

const TABS: { key: View; label: string; icon: React.ReactNode }[] = [
  { key: 'overview', label: '概览仪表盘', icon: <LayoutDashboard size={14} /> },
  { key: 'hierarchy', label: '制度体系树', icon: <ListTree size={14} /> },
  { key: 'graph', label: '制度关系图谱', icon: <Network size={14} /> },
  { key: 'matrix', label: '分类覆盖矩阵', icon: <Grid3x3 size={14} /> },
  { key: 'processes', label: '业务流程图', icon: <GitBranch size={14} /> },
  { key: 'lifecycle', label: '生命周期看板', icon: <CalendarClock size={14} /> },
];

interface Props {
  onBack: () => void;
}

const PolicyAtlasPage: React.FC<Props> = ({ onBack }) => {
  const data = usePolicyAtlas();
  const [view, setView] = useState<View>('overview');
  const [highlightIds, setHighlightIds] = useState<Set<string>>(new Set());
  const [detailId, setDetailId] = useState<string | null>(null);
  const [analysisOpen, setAnalysisOpen] = useState(false);

  const handleSelect = useCallback((id: string) => setDetailId(id), []);
  const handleHighlights = useCallback((ids: Set<string>) => setHighlightIds(ids), []);

  const reseed = async () => {
    if (!confirm('确定重置为国企示例数据？当前自定义数据将被清空。')) return;
    await policyAtlasApi.seed(true);
    data.refresh();
  };

  const fullHeight = view === 'graph' || view === 'lifecycle';

  return (
    <div className="pa-page">
      <div className="pa-topbar">
        <div className="pa-topbar__title">
          <button className="pa-btn" onClick={onBack} title="返回"><ChevronLeft size={16} /> 返回</button>
          <Database size={18} /> 制度全景 · Policy Atlas
          {data.overview && (
            <span style={{ fontSize: 'var(--fs-xs)', fontWeight: 400, opacity: 0.85, marginLeft: 8 }}>
              {data.overview.total} 项制度 · {data.overview.conflictTotal} 处冲突
            </span>
          )}
        </div>
        <div className="pa-topbar__actions">
          <button className="pa-btn" onClick={data.refresh} title="刷新"><RefreshCw size={14} /> 刷新</button>
          <button className="pa-btn" onClick={reseed} title="重置示例数据">示例数据</button>
          <button className="pa-btn pa-btn--solid" onClick={() => setAnalysisOpen(true)}>
            <Brain size={15} /> AI 健康度分析
          </button>
        </div>
      </div>

      <div className="pa-tabs">
        {TABS.map(t => (
          <button key={t.key} className={`pa-tab ${view === t.key ? 'pa-tab--active' : ''}`} onClick={() => setView(t.key)}>
            {t.icon} {t.label}
          </button>
        ))}
      </div>

      <div className={`pa-body ${fullHeight ? 'pa-body--scrollless' : ''}`}>
        {data.loading && <div className="pa-loading">加载制度数据中…</div>}
        {data.error && <div className="pa-empty">加载失败：{data.error}（请确认后端已启动）</div>}
        {!data.loading && !data.error && (
          <>
            {view === 'overview' && data.overview && data.constants && (
              <OverviewDashboard overview={data.overview} constants={data.constants} onOpenGraph={() => setView('graph')} />
            )}
            {view === 'hierarchy' && data.hierarchy && (
              <HierarchyTree hierarchy={data.hierarchy} onSelect={handleSelect} selectedId={detailId} />
            )}
            {view === 'graph' && data.graph && (
              <RelationGraph graph={data.graph} highlightIds={highlightIds} onSelectPolicy={handleSelect} />
            )}
            {view === 'matrix' && data.matrix && (
              <CategoryMatrix matrix={data.matrix} highlightIds={highlightIds} onSelectPolicy={handleSelect} />
            )}
            {view === 'processes' && <ProcessFlows processes={data.processes} onSelectPolicy={handleSelect} />}
            {view === 'lifecycle' && data.lifecycle && (
              <LifecycleKanban lifecycle={data.lifecycle} highlightIds={highlightIds} onSelectPolicy={handleSelect} />
            )}
          </>
        )}
      </div>

      <AnalysisPanel
        open={analysisOpen}
        onClose={() => setAnalysisOpen(false)}
        onHighlights={handleHighlights}
        onSelectPolicy={(id) => { setDetailId(id); }}
      />
      <PolicyDetailDrawer
        policyId={detailId}
        constants={data.constants}
        onClose={() => setDetailId(null)}
        onSelectPolicy={handleSelect}
      />
    </div>
  );
};

export default PolicyAtlasPage;
