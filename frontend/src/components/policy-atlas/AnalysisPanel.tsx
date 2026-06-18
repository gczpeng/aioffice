import { useState, useRef } from 'react';
import { X, Sparkles, Loader2, Brain, AlertTriangle, ShieldAlert, Lightbulb } from 'lucide-react';
import { streamAnalysis } from '../../api/policyAtlasApi';
import type { AnalysisItem } from '../../types/policyAtlas';

interface Props {
  open: boolean;
  onClose: () => void;
  onHighlights: (ids: Set<string>) => void;
  onSelectPolicy: (id: string) => void;
}

const SEV_LABEL: Record<string, string> = { high: '高', medium: '中', low: '低' };

const itemIcon = (type: string) => {
  if (type === 'coverage_gap') return <ShieldAlert size={15} color="#ea580c" />;
  if (type === 'aging_warning') return <AlertTriangle size={15} color="#d97706" />;
  if (type === 'conflict_hotspot') return <AlertTriangle size={15} color="#dc2626" />;
  if (type === 'recommendation') return <Lightbulb size={15} color="#2563eb" />;
  return null;
};

const AnalysisPanel: React.FC<Props> = ({ open, onClose, onHighlights, onSelectPolicy }) => {
  const [running, setRunning] = useState(false);
  const [phase, setPhase] = useState<string>('');
  const [items, setItems] = useState<AnalysisItem[]>([]);
  const [narrative, setNarrative] = useState('');
  const [score, setScore] = useState<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const start = async () => {
    setRunning(true); setItems([]); setNarrative(''); setScore(null); setPhase('准备中…');
    const ac = new AbortController();
    abortRef.current = ac;
    try {
      await streamAnalysis((event, data) => {
        if (event === 'phase') setPhase(data.message);
        else if (event === 'item') setItems(prev => [...prev, data.item as AnalysisItem]);
        else if (event === 'highlight') onHighlights(new Set<string>(data.node_ids || []));
        else if (event === 'score') setScore(data.score);
        else if (event === 'thought') setNarrative(prev => prev + `💭 ${data.text}`);
        else if (event === 'text') setNarrative(prev => prev + data.delta);
        else if (event === 'done') { setScore(data.score); setPhase('分析完成'); }
        else if (event === 'error') setPhase(`出错：${data.message}`);
      }, ac.signal);
    } catch (e: any) {
      if (e?.name !== 'AbortError') setPhase(`出错：${e?.message}`);
    } finally {
      setRunning(false);
    }
  };

  const stop = () => { abortRef.current?.abort(); setRunning(false); };

  return (
    <div className={`pa-analysis ${open ? 'pa-analysis--open' : ''}`}>
      <div className="pa-analysis__head">
        <span className="pa-analysis__title"><Brain size={16} /> AI 制度健康度分析</span>
        <button className="pa-btn" onClick={onClose}><X size={14} /></button>
      </div>
      <div className="pa-analysis__body">
        <div className="pa-analysis__score">
          {score !== null ? (
            <>
              <div className="pa-analysis__score-num">{score}</div>
              <div className="pa-analysis__score-label">综合健康度评分（满分 100）</div>
            </>
          ) : (
            <div className="pa-analysis__score-label">点击下方按钮，AI 将扫描全库并主动高亮风险制度</div>
          )}
        </div>

        {!running && items.length === 0 && (
          <button className="pa-btn pa-btn--solid" style={{ width: '100%', justifyContent: 'center', padding: 10, color: 'var(--color-text-inverse)', background: 'var(--color-primary)' }} onClick={start}>
            <Sparkles size={15} /> 开始 AI 分析
          </button>
        )}
        {running && (
          <button className="pa-btn" style={{ width: '100%', justifyContent: 'center', padding: 10 }} onClick={stop}>
            <Loader2 size={15} className="spin" /> 停止分析
          </button>
        )}
        {phase && <div className="pa-phase"><Loader2 size={12} className="spin" /> {phase}</div>}

        {items.length > 0 && (
          <div style={{ marginTop: 14 }}>
            <div style={{ fontSize: 'var(--fs-xs)', fontWeight: 600, color: 'var(--color-text-secondary)', marginBottom: 8 }}>结构化结论（已注入可视化）</div>
            {items.map((it, i) => {
              const ids = (it as any).policyIds || (it as any).target_ids || [];
              const sev = (it as any).severity || (it as any).priority || 'low';
              return (
                <div className="pa-finding" key={i} style={{ borderLeftColor: it.type === 'conflict_hotspot' ? 'var(--color-danger)' : it.type === 'recommendation' ? 'var(--color-primary)' : 'var(--color-warning)' }}>
                  <div className="pa-finding__head">
                    {itemIcon(it.type)}
                    <span className="pa-finding__title">{it.title}</span>
                    <span className={`pa-finding__sev pa-sev-${sev === 'high' ? 'high' : sev === 'medium' ? 'medium' : 'low'}`}>{SEV_LABEL[sev] || sev}</span>
                  </div>
                  <div className="pa-finding__desc">{it.desc}</div>
                  {ids.length > 0 && (
                    <div style={{ marginTop: 6, display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                      {ids.slice(0, 6).map((id: string) => (
                        <button key={id} onClick={() => onSelectPolicy(id)}
                          style={{ fontSize: 10, color: 'var(--color-primary)', background: 'var(--color-primary-soft)', border: 'none', borderRadius: 4, padding: '1px 6px', cursor: 'pointer' }}>
                          定位 →
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {narrative && <div className="pa-narrative">{narrative}</div>}
      </div>
    </div>
  );
};

export default AnalysisPanel;
