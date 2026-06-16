import { useState, useRef, useCallback } from 'react';
import axios, { AxiosRequestConfig } from 'axios';
import { Upload, FileText, ChevronLeft, Loader2, X, Users, Receipt } from 'lucide-react';
import './App.css';
import ReviewWorkspace from './components/ReviewWorkspace';
import Sidebar from './components/Sidebar';
import ExpertDBWorkspace from './components/expert/ExpertDBWorkspace';
import ReimbursementWorkspace from './components/reimbursement/ReimbursementWorkspace';
import { useSessions } from './hooks/useSessions';
import type { AppMode } from './types/expert';

export type { Paragraph, ReviewItem } from './types';

function App() {
  const { sessions, activeSession, createSession, switchSession, updateSession, deleteSession } = useSessions();
  const [appMode, setAppMode] = useState<AppMode>('docs');

  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadingType, setUploadingType] = useState<'main' | 'standard' | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const standardInputRef = useRef<HTMLInputElement>(null);

  if (!activeSession) return null;

  const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || `http://${window.location.hostname}:8000`;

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
    setAppMode('docs');
  };

  const handleReviewComplete = useCallback((result: { items: ReviewItem[]; thoughts: string }) => {
    updateSession({
      status: 'complete',
      reviewResult: { items: result.items, thoughts: result.thoughts, isComplete: true }
    });
  }, [updateSession]);

  const handleReviewError = useCallback((error: string) => {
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
      />
      <div className="app-main">
        {/* Reimbursement mode — always mounted, hidden via CSS to preserve state */}
        <div style={{ display: appMode === 'reimbursement' ? 'flex' : 'none', height: '100%', flexDirection: 'column' }}>
          <ReimbursementWorkspace onBack={() => setAppMode('docs')} />
        </div>

        {/* Expert mode — always mounted, hidden via CSS to preserve state */}
        <div style={{ display: appMode === 'expert' ? 'flex' : 'none', height: '100%', flexDirection: 'column' }}>
          <ExpertDBWorkspace onBack={handleExpertBack} />
        </div>

        {/* Docs mode */}
        <div style={{ display: (appMode === 'expert' || appMode === 'reimbursement') ? 'none' : 'block', height: '100%' }}>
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

                {/* Mode toggle */}
                <div className="mode-toggle">
                  <button
                    className={`mode-toggle__btn ${appMode === 'docs' ? 'mode-toggle__btn--active' : ''}`}
                    onClick={() => setAppMode('docs')}
                  >
                    <FileText size={14} /> AI Docs 审查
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
