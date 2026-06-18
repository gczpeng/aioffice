import { useState, useRef, useCallback, useEffect } from 'react';
import { flushSync } from 'react-dom';
import axios, { AxiosRequestConfig } from 'axios';
import { Upload, FileText, ChevronLeft, Loader2, X, Users, Receipt, Sparkles, Database } from 'lucide-react';
import './App.css';
import ReviewWorkspace from './components/ReviewWorkspace';
import Sidebar from './components/Sidebar';
import ExpertDBWorkspace from './components/expert/ExpertDBWorkspace';
import ReimbursementWorkspace from './components/reimbursement/ReimbursementWorkspace';
import PolicyAtlasPage from './components/policy-atlas/PolicyAtlasPage';
import AssistantHome from './components/assistant/AssistantHome';
import { useSessions } from './hooks/useSessions';
import type { AppMode } from './types/expert';
import type { AssistantMessage, AssistantScenario } from './types/assistant';
import type { ReimbursementScenarioType } from './types/reimbursement';
import { SCENARIO_LABELS } from './types/reimbursement';
import { detectScenario } from './api/reimbursementApi';

import type { Paragraph, ReviewItem } from './types';
export type { Paragraph, ReviewItem };

function genMsgId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return 'm-' + Math.random().toString(16).slice(2);
  }
}

function App() {
  const { sessions, activeSession, createSession, switchSession, updateSession, deleteSession } = useSessions();
  const [appMode, setAppModeRaw] = useState<AppMode>('assistant');

  // 模式切换走浏览器原生 View Transitions（内置 FLIP，交叉淡入），
  // 实现「进入/离开专题丝滑过渡」；不支持或用户偏好减少动效时降级为直接切换。
  // 所有 setAppMode(...) 调用点自动获得过渡，无需逐处改造。
  const setAppMode = useCallback((mode: AppMode) => {
    const reduceMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const doc = document as Document & {
      startViewTransition?: (cb: () => void) => unknown;
    };
    if (typeof doc.startViewTransition !== 'function' || reduceMotion) {
      setAppModeRaw(mode);
      return;
    }
    // flushSync 确保 React 在视图过渡捕获前后状态前完成 DOM 更新
    doc.startViewTransition(() => {
      flushSync(() => setAppModeRaw(mode));
    });
  }, []);

  // assistant 对话场景状态
  const [activeScenario, setActiveScenario] = useState<'docs' | 'reimbursement' | 'expert' | null>(null);
  const [initialScenarioType, setInitialScenarioType] = useState<ReimbursementScenarioType | null>(null);
  const [detecting, setDetecting] = useState(false);
  // 每次发起新报销自增，强制嵌入工作台重挂载（同会话内重置为新报销）
  const [reimbKey, setReimbKey] = useState(0);

  // docs 上传状态
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadingType, setUploadingType] = useState<'main' | 'standard' | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const standardInputRef = useRef<HTMLInputElement>(null);

  if (!activeSession) return null;

  // 切换会话 → 重置 assistant 场景触发态（报销现场由 session.reimbursement 恢复）
  useEffect(() => {
    setActiveScenario(null);
    setInitialScenarioType(null);
  }, [activeSession.id]);

  const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || `http://${window.location.hostname}:8000`;

  // ── assistant 消息辅助 ──
  const appendMessage = (
    role: AssistantMessage['role'],
    content: string,
    scenario?: AssistantScenario,
  ) => {
    const msg: AssistantMessage = { id: genMsgId(), role, content, createdAt: Date.now(), scenario };
    updateSession({ messages: [...(activeSession.messages ?? []), msg] });
  };

  const buildReimbursementGuide = (sub?: string | null): string => {
    const label = sub ? SCENARIO_LABELS[sub as ReimbursementScenarioType] ?? '报销' : '报销';
    return `我判断这是「${label}」场景。\n\n我会帮你：\n1. 匹配${label}模板\n2. 识别发票、行程单、水单等材料\n3. 自动填写可识别字段\n4. 标出需要你补充或确认的信息\n5. 生成报销申请单和材料包\n\n请在下方工作台上传相关材料，我会自动识别。`;
  };

  const handleAssistantSubmit = async (text: string, files?: File[]) => {
    const content = files && files.length ? `${text}${text ? '\n' : ''}（附 ${files.length} 个文件）` : text;
    if (content.trim()) appendMessage('user', content);
    setDetecting(true);
    try {
      const result = await detectScenario(text || (files?.length ? '上传文件' : ''));
      if (result.scenario === 'reimbursement') {
        const sub = (result.sub_scenario as ReimbursementScenarioType) || 'other';
        updateSession({ reimbursement: undefined }); // 清旧现场，发起新报销
        setReimbKey((k) => k + 1);
        setActiveScenario('reimbursement');
        setInitialScenarioType(sub);
        updateSession({ title: `${SCENARIO_LABELS[sub] ?? '报销'}报销` });
        appendMessage('assistant', buildReimbursementGuide(result.sub_scenario), 'reimbursement');
      } else if (result.scenario === 'expert') {
        appendMessage('assistant', '我会进入专家库，帮你查询、匹配相关专家。', 'expert');
        setAppMode('expert');
      } else if (result.scenario === 'docs') {
        appendMessage('assistant', '我会进入文档审查，帮你对照标准审查这份文档。', 'docs');
        setAppMode('docs');
      } else {
        appendMessage(
          'assistant',
          '我不太确定你要处理的事项。你可以试试：\n· 我要报销上周出差费用\n· 帮我审查这份合同\n· 帮我找相关领域的专家',
          'unknown',
        );
      }
    } catch {
      appendMessage('assistant', '场景识别暂时失败，请重试，或直接点击下方快捷入口。');
    } finally {
      setDetecting(false);
    }
  };

  const handleQuickStart = (text: string) => handleAssistantSubmit(text);

  // assistant 页是否嵌入报销工作台（新发起 或 已有报销现场）
  const showReimbWorkspace = activeScenario === 'reimbursement' || !!activeSession.reimbursement;

  // ── docs 上传逻辑（保留）──
  const handleUpload = async (file: File, type: 'main' | 'standard') => {
    setIsUploading(true);
    setUploadingType(type);
    setUploadProgress(0);
    const formData = new FormData();
    formData.append('file', file);

    try {
      const response = await axios.post(`${API_BASE_URL}/api/upload`, formData, {
        onUploadProgress: (e) => {
          if (e.total) {
            setUploadProgress(Math.round((e.loaded / e.total) * 100));
          }
        }
      } as AxiosRequestConfig);

      const title = type === 'main'
        ? response.data.filename.replace(/\.docx$/i, '')
        : activeSession.title;

      const patch: any = { title };
      if (type === 'main') {
        patch.mainFile = {
          id: response.data.file_id,
          name: response.data.filename,
          paragraphs: response.data.paragraphs,
          html: response.data.html
        };
      } else {
        patch.standardFile = {
          id: response.data.file_id,
          name: response.data.filename
        };
      }
      updateSession(patch);
    } catch (error) {
      console.error('Upload failed', error);
      alert('文件上传失败，请确保后端服务已启动');
    } finally {
      setIsUploading(false);
      setUploadingType(null);
      setUploadProgress(0);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>, type: 'main' | 'standard') => {
    const file = e.target.files?.[0];
    if (file) handleUpload(file, type);
    e.target.value = '';
  };

  const startReview = () => {
    if (!activeSession.mainFile || !activeSession.prompt) {
      alert("请先上传文档并输入审查要求");
      return;
    }
    updateSession({ status: 'reviewing', reviewResult: null });
  };

  const handleBack = () => {
    updateSession({ status: 'new' });
  };

  const handleExpertBack = () => {
    setAppMode('assistant');
  };

  const handleReviewComplete = useCallback((result: { items: ReviewItem[]; thoughts: string }) => {
    updateSession({
      status: 'complete',
      reviewResult: { items: result.items, thoughts: result.thoughts, isComplete: true }
    });
  }, [updateSession]);

  const handleReviewError = useCallback((_error: string) => {
    updateSession({ status: 'error' });
  }, [updateSession]);

  const showReview = activeSession.status === 'reviewing' || activeSession.status === 'complete';
  const mainFile = activeSession.mainFile;
  const prompt = activeSession.prompt;
  const standardFile = activeSession.standardFile;

  return (
    <div className="app-layout">
      <Sidebar
        sessions={sessions}
        activeSessionId={activeSession.id}
        onSwitch={switchSession}
        onCreate={createSession}
        onDelete={deleteSession}
        mode={appMode}
        onNavigate={setAppMode}
      />
      <div className="app-main">
        {/* Assistant 模式（默认）—— 平台级对话首页 + 嵌入报销工作台 */}
        <div style={{ display: appMode === 'assistant' ? 'block' : 'none', height: '100%' }}>
          <AssistantHome
            messages={activeSession.messages ?? []}
            onSubmit={handleAssistantSubmit}
            onQuickStart={handleQuickStart}
            busy={detecting}
          >
            {showReimbWorkspace && (
              <ReimbursementWorkspace
                key={`${activeSession.id}-${reimbKey}`}
                embedded
                initialScenarioType={initialScenarioType ?? undefined}
                sessionState={activeSession.reimbursement}
                onSessionStateChange={(state) => updateSession({ reimbursement: state })}
                onEmitMessage={(msg) => appendMessage('assistant', msg, 'reimbursement')}
                onClose={() => {
                  setActiveScenario(null);
                  setInitialScenarioType(null);
                  updateSession({ reimbursement: undefined });
                }}
              />
            )}
          </AssistantHome>
        </div>

        {/* Reimbursement 全屏（兜底入口）—— always mounted, hidden via CSS */}
        <div style={{ display: appMode === 'reimbursement' ? 'flex' : 'none', height: '100%', flexDirection: 'column' }}>
          <ReimbursementWorkspace onBack={() => setAppMode('assistant')} />
        </div>

        {/* Policy Atlas 制度全景 —— always mounted, hidden via CSS */}
        <div style={{ display: appMode === 'policy' ? 'flex' : 'none', height: '100%', flexDirection: 'column' }}>
          <PolicyAtlasPage onBack={() => setAppMode('assistant')} />
        </div>

        {/* Expert 模式 —— always mounted, hidden via CSS */}
        <div style={{ display: appMode === 'expert' ? 'flex' : 'none', height: '100%', flexDirection: 'column' }}>
          <ExpertDBWorkspace onBack={handleExpertBack} />
        </div>

        {/* Docs 模式 */}
        <div style={{ display: appMode === 'docs' ? 'block' : 'none', height: '100%' }}>
          {showReview ? (
            <div className="rw-page">
              <div className="rw-topbar">
                <div className="rw-topbar__left">
                  <button className="rw-topbar__back" onClick={handleBack}>
                    <ChevronLeft size={20} /> 返回
                  </button>
                  <span className="rw-topbar__title">正在审查: {mainFile?.name}</span>
                </div>
              </div>
              <div className="rw-page__body">
                {mainFile ? (
                  <ReviewWorkspace
                    key={activeSession.id}
                    mainFile={mainFile}
                    standardFileId={standardFile?.id}
                    prompt={prompt}
                    onComplete={() => {}}
                    onReviewComplete={handleReviewComplete}
                    onReviewError={handleReviewError}
                    existingResult={activeSession.reviewResult}
                  />
                ) : (
                  <div className="rw-error">数据加载失败，请返回重试</div>
                )}
              </div>
            </div>
          ) : (
            <div className="chat-container">
              <div className="chat-box">
                <h2 className="chat-box__title">AI Docs 内容审查</h2>
                <div className="input-area">
                  <textarea
                    placeholder="请输入审查要求..."
                    value={prompt}
                    onChange={(e) => updateSession({ prompt: e.target.value })}
                  />

                  <div className="file-upload-list">
                    {isUploading && uploadingType === 'main' && (
                      <div className="file-chip file-chip--uploading">
                        <Loader2 size={14} className="spin" />
                        <span>上传中 {uploadProgress}%</span>
                        <div className="file-chip__progress">
                          <div className="file-chip__progress-bar" style={{ width: `${uploadProgress}%` }} />
                        </div>
                      </div>
                    )}
                    {mainFile && !isUploading && (
                      <div className="file-chip">
                        <FileText size={14} /> {mainFile.name} (待审查)
                        <button className="file-chip__remove" onClick={() => updateSession({ mainFile: null })} title="移除文档">
                          <X size={12} />
                        </button>
                      </div>
                    )}
                    {isUploading && uploadingType === 'standard' && (
                      <div className="file-chip file-chip--standard file-chip--uploading">
                        <Loader2 size={14} className="spin" />
                        <span>上传中 {uploadProgress}%</span>
                        <div className="file-chip__progress">
                          <div className="file-chip__progress-bar" style={{ width: `${uploadProgress}%` }} />
                        </div>
                      </div>
                    )}
                    {standardFile && !isUploading && (
                      <div className="file-chip file-chip--standard">
                        <FileText size={14} /> {standardFile.name} (标准)
                        <button className="file-chip__remove" onClick={() => updateSession({ standardFile: null })} title="移除标准文档">
                          <X size={12} />
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="action-bar">
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <input
                        type="file"
                        ref={fileInputRef}
                        className="hidden-input"
                        onChange={(e) => handleFileChange(e, 'main')}
                        accept=".docx"
                      />
                      <button className="btn-secondary" onClick={() => fileInputRef.current?.click()}>
                        <Upload size={18} style={{ marginRight: '6px' }} /> 上传文档
                      </button>

                      <input
                        type="file"
                        ref={standardInputRef}
                        className="hidden-input"
                        onChange={(e) => handleFileChange(e, 'standard')}
                        accept=".docx"
                      />
                      <button className="btn-secondary" onClick={() => standardInputRef.current?.click()}>
                        <FileText size={18} style={{ marginRight: '6px' }} /> 上传标准
                      </button>
                    </div>

                    <button
                      onClick={startReview}
                      disabled={!mainFile || !prompt || isUploading}
                    >
                      {isUploading ? "正在处理..." : "开始审查"}
                    </button>
                  </div>

                  {/* Mode toggle（兜底快速入口）*/}
                  <div className="mode-toggle">
                    <button
                      className={`mode-toggle__btn ${appMode === 'assistant' ? 'mode-toggle__btn--active' : ''}`}
                      onClick={() => setAppMode('assistant')}
                    >
                      <Sparkles size={14} /> 智能助手
                    </button>
                    <button
                      className={`mode-toggle__btn ${appMode === 'policy' ? 'mode-toggle__btn--active' : ''}`}
                      onClick={() => setAppMode('policy')}
                    >
                      <Database size={14} /> 制度全景
                    </button>
                    <button
                      className={`mode-toggle__btn ${appMode === 'docs' ? 'mode-toggle__btn--active' : ''}`}
                      onClick={() => setAppMode('docs')}
                    >
                      <FileText size={14} /> Docx 审查
                    </button>
                    <button
                      className={`mode-toggle__btn ${appMode === 'reimbursement' ? 'mode-toggle__btn--active' : ''}`}
                      onClick={() => setAppMode('reimbursement')}
                    >
                      <Receipt size={14} /> 智能报销
                    </button>
                    <button
                      className={`mode-toggle__btn ${appMode === 'expert' ? 'mode-toggle__btn--active' : ''}`}
                      onClick={() => setAppMode('expert')}
                    >
                      <Users size={14} /> 专家库
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default App;
