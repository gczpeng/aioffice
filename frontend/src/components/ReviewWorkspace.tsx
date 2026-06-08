import { useEffect, useState, useRef, useCallback, useMemo } from 'react';
import { ReviewItem } from '../types';
import { AlertTriangle, AlertCircle, Info, ChevronDown, ChevronRight, ArrowUpDown, FileText } from 'lucide-react';

interface Props {
  mainFile: { id: string; name: string; paragraphs: { id: string; text: string; type: string }[]; html?: string };
  standardFileId?: string;
  prompt: string;
  onComplete: () => void;
  onReviewComplete?: (result: { items: ReviewItem[]; thoughts: string }) => void;
  onReviewError?: (error: string) => void;
  existingResult?: { items: ReviewItem[]; thoughts: string } | null;
}

type Severity = 'high' | 'medium' | 'low';
type FilterSeverity = 'all' | Severity;
type SortBy = 'default' | 'severity' | 'paragraph';

const SEVERITY_CONFIG: Record<Severity, { label: string; color: string; bg: string; border: string; icon: React.ReactNode }> = {
  high: { label: '高', color: '#b91c1c', bg: '#fee2e2', border: '#ef4444', icon: <AlertCircle size={12} /> },
  medium: { label: '中', color: '#92400e', bg: '#fef3c7', border: '#f59e0b', icon: <AlertTriangle size={12} /> },
  low: { label: '低', color: '#1e40af', bg: '#dbeafe', border: '#3b82f6', icon: <Info size={12} /> },
};

const SEVERITY_ORDER: Record<Severity, number> = { high: 0, medium: 1, low: 2 };

const ReviewWorkspace: React.FC<Props> = ({ mainFile, standardFileId, prompt, onComplete, onReviewComplete, onReviewError, existingResult }) => {
  const [thoughts, setThoughts] = useState(existingResult?.thoughts || '');
  const [items, setItems] = useState<ReviewItem[]>(existingResult?.items || []);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rightPaneWidth, setRightPaneWidth] = useState(450);
  const [isResizing, setIsResizing] = useState(false);
  const [showRawText, setShowRawText] = useState(false);
  const [debugOutput, setDebugOutput] = useState('');
  const [isThinking, setIsThinking] = useState(false);
  const [isComplete, setIsComplete] = useState(!!existingResult?.items?.length);
  const onReviewCompleteRef = useRef(onReviewComplete);
  const onReviewErrorRef = useRef(onReviewError);
  onReviewCompleteRef.current = onReviewComplete;
  onReviewErrorRef.current = onReviewError;
  const [thoughtsCollapsed, setThoughtsCollapsed] = useState(false);
  const [filter, setFilter] = useState<FilterSeverity>('all');
  const [sortBy, setSortBy] = useState<SortBy>('default');
  // Track which items are new (for slide-in animation only)
  const [newItemIds, setNewItemIds] = useState<Set<string>>(new Set());

  const isResizingRef = useRef(false);
  const itemsListRef = useRef<HTMLDivElement>(null);
  const itemsEndRef = useRef<HTMLDivElement>(null);
  const thoughtsContentRef = useRef<HTMLDivElement>(null);
  const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || `http://${window.location.hostname}:8000`;

  // Resizing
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
      if (newWidth > 250 && newWidth < window.innerWidth * 0.8) {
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

  // Auto-collapse thoughts when first item arrives
  useEffect(() => {
    if (items.length > 0 && !thoughtsCollapsed) {
      setThoughtsCollapsed(true);
    }
  }, [items.length, thoughtsCollapsed]);

  // Auto-scroll thoughts content to bottom as new text arrives
  useEffect(() => {
    if (!thoughtsCollapsed && thoughtsContentRef.current) {
      thoughtsContentRef.current.scrollTop = thoughtsContentRef.current.scrollHeight;
    }
  }, [thoughts, thoughtsCollapsed]);

  // F2: Smart auto-scroll — only scroll if user is near bottom
  useEffect(() => {
    const list = itemsListRef.current;
    if (!list || !itemsEndRef.current) return;
    const distFromBottom = list.scrollHeight - list.scrollTop - list.clientHeight;
    if (distFromBottom < 150) {
      itemsEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [items.length]);

  // Paragraph issues map for document markers
  const paragraphIssues = useMemo(() => {
    const map = new Map<string, ReviewItem[]>();
    items.forEach(item => {
      const existing = map.get(item.id) || [];
      existing.push(item);
      map.set(item.id, existing);
    });
    return map;
  }, [items]);

  // Filtered and sorted items
  const displayItems = useMemo(() => {
    let result = items;
    if (filter !== 'all') {
      result = result.filter(item => item.severity === filter);
    }
    if (sortBy === 'severity') {
      result = [...result].sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
    } else if (sortBy === 'paragraph') {
      result = [...result].sort((a, b) => {
        const numA = parseInt(a.id.replace('p_', ''));
        const numB = parseInt(b.id.replace('p_', ''));
        return numA - numB;
      });
    }
    return result;
  }, [items, filter, sortBy]);

  const severityCounts = useMemo(() => ({
    all: items.length,
    high: items.filter(i => i.severity === 'high').length,
    medium: items.filter(i => i.severity === 'medium').length,
    low: items.filter(i => i.severity === 'low').length,
  }), [items]);

  // F1: SSE streaming with AbortController for cleanup
  // F1: SSE streaming — skip if existing result loaded from history
  useEffect(() => {
    if (existingResult?.items?.length) return;
    const controller = new AbortController();

    const startReviewStream = async () => {
      const formData = new FormData();
      formData.append('file_id', mainFile.id);
      formData.append('prompt', prompt);
      if (standardFileId) formData.append('standard_file_id', standardFileId);

      try {
        const response = await fetch(`${API_BASE_URL}/api/review`, {
          method: 'POST',
          body: formData,
          signal: controller.signal,
        });

        if (!response.ok) {
          const errorData = await response.json().catch(() => ({ detail: 'Unknown error' }));
          throw new Error(errorData.detail || `Server returned ${response.status}`);
        }

        const reader = response.body?.getReader();
        if (!reader) throw new Error('Response body is not readable');

        const decoder = new TextDecoder();
        let buffer = '';
        let currentEventType = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';

          for (const line of lines) {
            const trimmed = line.trim();

            if (trimmed.startsWith('event: ')) {
              currentEventType = trimmed.slice(7).trim();
            } else if (trimmed.startsWith('data: ')) {
              const dataStr = trimmed.slice(6);
              setDebugOutput(prev => prev + `[${currentEventType}] ${dataStr}\n`);

              try {
                const data = JSON.parse(dataStr);

                if (currentEventType === 'thought') {
                  setIsThinking(true);
                  setThoughts(prev => prev + (data.content || ''));
                } else if (currentEventType === 'item') {
                  setIsThinking(false);
                  if (data.item) {
                    const itemId = `${data.item.id}-${Date.now()}`;
                    setItems(prev => [...prev, data.item]);
                    setNewItemIds(prev => new Set(prev).add(itemId));
                    setTimeout(() => {
                      setNewItemIds(prev => { const s = new Set(prev); s.delete(itemId); return s; });
                    }, 500);
                  }
                } else if (currentEventType === 'done') {
                  setIsComplete(true);
                  setIsThinking(false);
                  onComplete();
                  setTimeout(() => {
                    setItems(currentItems => {
                      setThoughts(currentThoughts => {
                        onReviewCompleteRef.current?.({ items: currentItems, thoughts: currentThoughts });
                        return currentThoughts;
                      });
                      return currentItems;
                    });
                  }, 0);
                } else if (currentEventType === 'raw_text') {
                  setDebugOutput(prev => prev + (data.content || ''));
                }
              } catch {
                // Ignore parse errors for individual events
              }
            }
          }
        }
      } catch (err: any) {
        if (err.name === 'AbortError') return;
        console.error('Streaming failed:', err);
        setError(err.message || '审查请求失败');
        onReviewErrorRef.current?.(err.message || '审查请求失败');
      }
    };

    startReviewStream();
    return () => controller.abort();
  }, [mainFile.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // F4: Scroll to paragraph — persistent highlight + temporary active flash
  const scrollToParagraph = useCallback((id: string) => {
    // Remove previous active highlight
    if (highlightedId) {
      const prevEl = document.getElementById(highlightedId);
      if (prevEl) prevEl.classList.remove('highlight-active');
    }
    setHighlightedId(id);
    const element = document.getElementById(id);
    if (element) {
      element.scrollIntoView({ behavior: 'smooth', block: 'center' });
      element.classList.add('highlight-active');
      // Remove active flash after 3s, persistent severity marker remains
      setTimeout(() => {
        element.classList.remove('highlight-active');
      }, 3000);
    }
  }, [highlightedId]);

  // Apply persistent document markers (severity-colored, always visible)
  useEffect(() => {
    document.querySelectorAll('.doc-issue-marker').forEach(el => el.remove());
    document.querySelectorAll('[data-has-issue]').forEach(el => {
      el.removeAttribute('data-has-issue');
      el.classList.remove('doc-element--has-issue-high', 'doc-element--has-issue-medium', 'doc-element--has-issue-low');
    });

    paragraphIssues.forEach((issueList, paragraphId) => {
      const el = document.getElementById(paragraphId);
      if (!el) return;

      const highestSeverity = issueList.reduce<Severity>((highest, item) =>
        SEVERITY_ORDER[item.severity] < SEVERITY_ORDER[highest] ? item.severity : highest
      , 'low' as Severity);

      el.setAttribute('data-has-issue', highestSeverity);
      el.classList.add(`doc-element--has-issue-${highestSeverity}`);

      const marker = document.createElement('span');
      marker.className = 'doc-issue-marker';
      const badge = document.createElement('span');
      badge.className = `doc-issue-marker__badge doc-issue-marker__badge--${highestSeverity}`;
      badge.textContent = `${issueList.length}个问题`;
      marker.appendChild(badge);
      el.appendChild(marker);
    });
  }, [paragraphIssues]);

  const cycleSort = useCallback(() => {
    setSortBy(prev => {
      const modes: SortBy[] = ['default', 'severity', 'paragraph'];
      return modes[(modes.indexOf(prev) + 1) % modes.length];
    });
  }, []);

  const sortLabels: Record<SortBy, string> = { default: '默认排序', severity: '按严重度', paragraph: '按段落' };

  if (error && items.length === 0) {
    return (
      <div className="rw-error">
        <h3>出错了</h3>
        <p>{error}</p>
        <button className="btn-secondary" onClick={() => window.location.reload()}>返回重试</button>
      </div>
    );
  }

  const statusText = !isComplete && !thoughts && items.length === 0
    ? '正在连接审查引擎...'
    : isThinking
    ? 'AI 正在思考...'
    : !isComplete
    ? '正在生成审查结果...'
    : `审查完成，共发现 ${items.length} 个问题`;

  return (
    <div className="rw-container">
      {/* Left Pane: Document */}
      <div className="rw-doc-pane">
        <div className="rw-doc-pane__header">
          <h3>原文预览</h3>
          <span className="rw-doc-pane__file-id">{mainFile.name}</span>
        </div>

        {mainFile.html ? (
          <div className="mammoth-content" dangerouslySetInnerHTML={{ __html: mainFile.html }} />
        ) : (
          <div className="rw-text-content">
            {mainFile.paragraphs.map(p => (
              <div key={p.id} id={p.id} className={`doc-paragraph ${highlightedId === p.id ? 'highlight-active' : ''}`}>
                {p.text}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Divider */}
      <div
        className={`rw-divider ${isResizing ? 'rw-divider--active' : ''}`}
        onMouseDown={startResizing}
      />

      {/* Right Pane: Results */}
      <div className="rw-results-pane" style={{ width: `${rightPaneWidth}px` }}>
        <div className="rw-results-header">
          <div className="rw-results-header__left">
            <span className="rw-results-header__title">审查建议</span>
            <span className="rw-results-header__count">{items.length}</span>
          </div>
          <button className="rw-results-header__toggle" onClick={() => setShowRawText(!showRawText)}>
            {showRawText ? '显示卡片' : '原始输出'}
          </button>
        </div>

        {!isComplete && (
          <div className="rw-status-bar">
            <span className={`rw-status-bar__dot ${!isComplete ? 'rw-status-bar__dot--pulse' : ''}`} />
            <span className="rw-status-bar__text">{statusText}</span>
          </div>
        )}

        {/* Inline error bar if we have partial results */}
        {error && items.length > 0 && (
          <div className="rw-error-bar">{error}</div>
        )}

        {thoughts && !showRawText && (
          <div className={`rw-thoughts ${thoughtsCollapsed ? 'rw-thoughts--collapsed' : ''}`}>
            <div className="rw-thoughts__header" onClick={() => setThoughtsCollapsed(!thoughtsCollapsed)}>
              {thoughtsCollapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
              <span>AI 思考过程</span>
              {thoughtsCollapsed && <span className="rw-thoughts__collapsed-hint">点击展开</span>}
            </div>
            {!thoughtsCollapsed && (
              <div className="rw-thoughts__content" ref={thoughtsContentRef}>
                {thoughts}
                {isThinking && <span className="rw-thoughts__cursor" />}
              </div>
            )}
          </div>
        )}

        {items.length > 0 && !showRawText && (
          <div className="rw-filter-bar">
            {(['all', 'high', 'medium', 'low'] as FilterSeverity[]).map(sev => (
              <button
                key={sev}
                className={`rw-filter-pill ${filter === sev ? 'rw-filter-pill--active' : ''} ${sev !== 'all' ? `rw-filter-pill--${sev}` : ''}`}
                onClick={() => setFilter(sev)}
              >
                {sev === 'all' ? '全部' : SEVERITY_CONFIG[sev].label} ({severityCounts[sev]})
              </button>
            ))}
            <button className="rw-filter-sort" onClick={cycleSort}>
              <ArrowUpDown size={12} /> {sortLabels[sortBy]}
            </button>
          </div>
        )}

        <div className="rw-items-list" ref={itemsListRef}>
          {showRawText ? (
            <div className="rw-raw-output">
              <pre>{debugOutput}</pre>
            </div>
          ) : (
            <>
              {displayItems.length === 0 && !thoughts && (
                <div className="rw-empty">正在启动审查引擎...</div>
              )}
              {displayItems.length === 0 && thoughts && !isComplete && (
                <div className="rw-empty">AI 正在分析文档内容，请稍候...</div>
              )}

              {displayItems.map((item, idx) => {
                const sev = SEVERITY_CONFIG[item.severity];
                const paragraphNum = parseInt(item.id.replace('p_', '')) + 1;
                const cardKey = `${item.id}-${idx}`;
                const isNew = newItemIds.has(cardKey);
                return (
                  <div
                    key={cardKey}
                    className={`rw-review-card rw-review-card--${item.severity} ${isNew ? 'rw-review-card--new' : ''}`}
                    onClick={() => scrollToParagraph(item.id)}
                  >
                    <div className="rw-review-card__header">
                      <span className="rw-review-card__severity" style={{ background: sev.bg, color: sev.color }}>
                        {sev.icon} {sev.label}
                      </span>
                      {item.category && (
                        <span className="rw-review-card__category">{item.category}</span>
                      )}
                      <button
                        className="rw-review-card__paragraph-link"
                        onClick={(e) => { e.stopPropagation(); scrollToParagraph(item.id); }}
                      >
                        <FileText size={11} /> 第{paragraphNum}段
                      </button>
                    </div>

                    <p className="rw-review-card__content">{item.content}</p>

                    {item.quote && (
                      <div className="rw-review-card__quote">
                        {item.quote}
                      </div>
                    )}

                    {item.suggestion && (
                      <div className="rw-review-card__suggestion">
                        <strong>建议：</strong>{item.suggestion}
                      </div>
                    )}
                  </div>
                );
              })}
              <div ref={itemsEndRef} />
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default ReviewWorkspace;
