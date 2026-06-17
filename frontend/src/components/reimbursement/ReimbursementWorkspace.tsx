import { useState, useEffect, useRef } from 'react';
import { ChevronLeft, Receipt, X } from 'lucide-react';
import '../../styles/reimbursement.css';
import type {
  ReimbursementStage,
  ReimbursementScenarioType,
  FieldStatus,
  Template,
  Material,
  PreviewResponse,
  FormField,
  GenerateResponse,
  ReimbursementSessionState,
} from '../../types/reimbursement';
import { SCENARIO_LABELS } from '../../types/reimbursement';
import {
  getTemplates,
  createReimbursementTask,
  uploadMaterials,
  previewReimbursement,
  confirmFields,
  generateReimbursement,
  getDownloadUrl,
} from '../../api/reimbursementApi';
import ReimbursementAiProgress from './ReimbursementAiProgress';
import TemplateInsightPanel from './TemplateInsightPanel';
import MaterialUploadPanel from './MaterialUploadPanel';
import RecognitionProgressPanel from './RecognitionProgressPanel';
import FieldReviewPanel from './FieldReviewPanel';
import GenerateReadyPanel from './GenerateReadyPanel';
import GenerateResultPanel from './GenerateResultPanel';

interface Props {
  /** 全屏模式返回按钮（可选）。 */
  onBack?: () => void;
  /** 嵌入对话流模式：去掉顶栏与大步骤条，改为轻量场景卡。 */
  embedded?: boolean;
  /** 由 detectScenario 推断的初始子场景；有值时跳过手动选择，自动加载模板并建任务。 */
  initialScenarioType?: ReimbursementScenarioType;
  /** 会话持久化状态：mount 时据此恢复报销现场。 */
  sessionState?: ReimbursementSessionState;
  /** 关键状态变化回写 session（持久化）。每次回写全量 state，App 侧整体替换 reimbursement。 */
  onSessionStateChange?: (state: ReimbursementSessionState) => void;
  /** 把 AI 语气消息推回对话流。 */
  onEmitMessage?: (message: string) => void;
  /** embedded 关闭工作台。 */
  onClose?: () => void;
}

const ATTENTION: ReadonlySet<FieldStatus> = new Set(['missing', 'low_confidence', 'conflict']);

/**
 * 智能报销工作台 —— AI 引导式工作台（取代旧步骤页）。
 * 支持嵌入对话流（embedded）与全屏两种形态；initialScenarioType 有值时自动建任务并进入材料上传；
 * 上传后自动识别；字段按需处理/AI已处理分组；确认与生成拆分为两步。
 */
const ReimbursementWorkspace: React.FC<Props> = ({
  onBack,
  embedded,
  initialScenarioType,
  sessionState,
  onSessionStateChange,
  onEmitMessage,
  onClose,
}) => {
  const [stage, setStage] = useState<ReimbursementStage>(sessionState?.stage ?? 'intent_confirmed');
  const [scenarioType, setScenarioType] = useState<ReimbursementScenarioType>(
    initialScenarioType || sessionState?.scenarioType || 'other',
  );
  const [taskId, setTaskId] = useState<number | null>(sessionState?.taskId ?? null);

  const [templates, setTemplates] = useState<Template[]>([]);
  const [selectedTemplateIds, setSelectedTemplateIds] = useState<number[]>(
    sessionState?.selectedTemplateIds ?? [],
  );
  const [loadingTemplates, setLoadingTemplates] = useState(false);

  const [materials, setMaterials] = useState<Material[]>(sessionState?.materials ?? []);
  const [uploading, setUploading] = useState(false);

  const [previewData, setPreviewData] = useState<PreviewResponse | null>(sessionState?.previewData ?? null);
  const [formFields, setFormFields] = useState<FormField[]>(sessionState?.formFields ?? []);

  const [generateResult, setGenerateResult] = useState<GenerateResponse | null>(
    sessionState?.generateResult ?? null,
  );
  const [confirming, setConfirming] = useState(false);
  const [generating, setGenerating] = useState(false);

  const [error, setError] = useState<string | undefined>(undefined);

  const autoTaskDone = useRef(false);

  // 场景变化 → 加载模板并默认全选；embedded 自动模式下就绪后自动建任务进入上传阶段
  useEffect(() => {
    let cancelled = false;
    setLoadingTemplates(true);
    setError(undefined);
    getTemplates(scenarioType)
      .then((list) => {
        if (cancelled) return;
        setTemplates(list);
        setSelectedTemplateIds((prev) => (prev.length ? prev : list.map((t) => t.id)));
        // embedded 自动模式（非恢复、尚未建任务）→ 自动建任务并进入材料上传
        const restoring = !!sessionState?.stage && sessionState.stage !== 'intent_confirmed';
        if (
          embedded &&
          initialScenarioType &&
          !autoTaskDone.current &&
          taskId == null &&
          !restoring
        ) {
          autoTaskDone.current = true;
          createReimbursementTask({
            scenario_type: scenarioType,
            user_id: 1,
            template_ids: list.map((t) => t.id),
          })
            .then((task) => {
              if (cancelled) return;
              setTaskId(task.id);
              setStage('template_selected');
            })
            .catch((e) => {
              if (!cancelled) setError((e as Error).message);
            });
        }
      })
      .catch((e) => {
        if (!cancelled) setError((e as Error).message);
      })
      .finally(() => {
        if (!cancelled) setLoadingTemplates(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scenarioType]);

  // 关键状态变化 → 回写 session（持久化），用 ref 避免回调引用变化触发循环
  const stateChangeRef = useRef(onSessionStateChange);
  stateChangeRef.current = onSessionStateChange;
  useEffect(() => {
    stateChangeRef.current?.({
      taskId,
      scenarioType,
      stage,
      selectedTemplateIds,
      materials,
      previewData,
      formFields,
      generateResult,
    });
  }, [taskId, scenarioType, stage, selectedTemplateIds, materials, previewData, formFields, generateResult]);

  const handleScenarioChange = (s: ReimbursementScenarioType) => {
    setScenarioType(s);
    setError(undefined);
  };

  const handleToggleTemplate = (id: number) => {
    setSelectedTemplateIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  // 手动模式：选好场景/模板后建任务并进入上传
  const handleProceed = async () => {
    setError(undefined);
    try {
      const task = await createReimbursementTask({
        scenario_type: scenarioType,
        user_id: 1,
        template_ids: selectedTemplateIds,
      });
      setTaskId(task.id);
      setStage('template_selected');
    } catch (e) {
      setError((e as Error).message);
    }
  };

  // 上传材料 → 合并 → 自动识别（不再要求手动点预览）
  const handleUpload = async (files: File[]) => {
    setUploading(true);
    setError(undefined);
    try {
      const newMats = await uploadMaterials({ taskId: taskId ?? undefined, files });
      const allMats = [...materials, ...newMats];
      setMaterials(allMats);
      onEmitMessage?.(`已收到 ${newMats.length} 份材料，我开始识别并抽取字段。`);
      await handlePreview(allMats);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setUploading(false);
    }
  };

  // OCR + LLM 识别预览（接收材料数组，避免读到旧 state）
  const handlePreview = async (targetMaterials: Material[] = materials) => {
    if (targetMaterials.length === 0) return;
    setStage('recognizing');
    setError(undefined);
    try {
      const data = await previewReimbursement({
        user_id: 1,
        task_id: taskId ?? undefined,
        scenario_type: scenarioType,
        template_ids: selectedTemplateIds,
        material_ids: targetMaterials.map((m) => m.id),
      });
      setPreviewData(data);
      setFormFields(data.form_fields);
      setStage('field_preview');
      onEmitMessage?.(buildPreviewSummary(data));
    } catch (e) {
      setError((e as Error).message);
      setStage('template_selected');
    }
  };

  const handleFieldChange = (key: string, value: string) => {
    setFormFields((prev) =>
      prev.map((f) => (f.field_key === key ? { ...f, value, status: 'modified' } : f)),
    );
  };

  // 仅确认字段 → 进入生成前检查（不再直接生成）
  const handleConfirm = async () => {
    if (!taskId) return;
    setConfirming(true);
    setError(undefined);
    try {
      await confirmFields({ task_id: taskId, form_fields: formFields });
      setStage('confirmed');
      onEmitMessage?.('信息已确认。检查通过后即可生成报销材料包。');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setConfirming(false);
    }
  };

  // 生成文档（在生成前检查通过后单独触发）
  const handleGenerate = async () => {
    if (!taskId) return;
    setGenerating(true);
    setError(undefined);
    try {
      const result = await generateReimbursement({
        task_id: taskId,
        template_ids: selectedTemplateIds,
        form_fields: formFields,
      });
      setGenerateResult(result);
      setStage('generated');
      onEmitMessage?.(
        `已为你生成 ${result.files.length} 份报销文档${result.zip_file ? '与完整材料包' : ''}，可下载后提交。`,
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setGenerating(false);
    }
  };

  const handleDownload = (fileId: number, fileName: string) => {
    const a = document.createElement('a');
    a.href = getDownloadUrl(fileId);
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleReset = async () => {
    setMaterials([]);
    setPreviewData(null);
    setFormFields([]);
    setGenerateResult(null);
    setError(undefined);
    setSelectedTemplateIds(templates.map((t) => t.id));
    onEmitMessage?.('已发起新的报销，请重新上传材料。');
    if (embedded) {
      autoTaskDone.current = false;
      await handleProceed();
    } else {
      setTaskId(null);
      setStage('intent_confirmed');
    }
  };

  const attentionCount = formFields.filter((f) => ATTENTION.has(f.status)).length;
  const autoFilledCount = formFields.length - attentionCount;

  const body = (
    <>
      <ReimbursementAiProgress
        stage={stage}
        scenarioLabel={SCENARIO_LABELS[scenarioType]}
        templatesCount={templates.length}
        materialsCount={materials.length}
        autoFilledCount={autoFilledCount}
        attentionCount={attentionCount}
      />

      {error && <div className="rb-error-box">{error}</div>}

      {stage === 'intent_confirmed' && (
        <TemplateInsightPanel
          scenarioType={scenarioType}
          onScenarioChange={handleScenarioChange}
          templates={templates}
          selectedIds={selectedTemplateIds}
          onToggle={handleToggleTemplate}
          loadingTemplates={loadingTemplates}
          onProceed={handleProceed}
        />
      )}

      {stage === 'template_selected' && (
        <MaterialUploadPanel
          materials={materials}
          onUpload={handleUpload}
          uploading={uploading}
          onRecognize={() => handlePreview()}
          onBack={() => setStage('intent_confirmed')}
        />
      )}

      {stage === 'recognizing' && <RecognitionProgressPanel />}

      {(stage === 'field_preview' || stage === 'waiting_user_fill') && previewData && (
        <FieldReviewPanel
          previewData={previewData}
          formFields={formFields}
          onFieldChange={handleFieldChange}
          onConfirm={handleConfirm}
          confirming={confirming}
          onBack={() => setStage('template_selected')}
        />
      )}

      {stage === 'confirmed' && (
        <GenerateReadyPanel
          formFields={formFields}
          materials={materials}
          selectedTemplateIds={selectedTemplateIds}
          onGenerate={handleGenerate}
          onBack={() => setStage('field_preview')}
          generating={generating}
        />
      )}

      {stage === 'generated' && generateResult && (
        <GenerateResultPanel
          result={generateResult}
          onDownload={handleDownload}
          onBack={() => {
            setGenerateResult(null);
            setStage('confirmed');
          }}
          onReset={handleReset}
        />
      )}
    </>
  );

  if (embedded) {
    return (
      <div className="rb-workbench-card">
        <div className="rb-workbench-card__header">
          <div className="rb-workbench-card__title">
            <Receipt size={16} /> {SCENARIO_LABELS[scenarioType]}报销工作台
          </div>
          {onClose && (
            <button className="rb-workbench-card__close" onClick={onClose} title="关闭工作台">
              <X size={16} />
            </button>
          )}
        </div>
        <div className="rb-workbench-card__body">{body}</div>
      </div>
    );
  }

  return (
    <div className="rb-page">
      <div className="rb-topbar">
        <div className="rb-topbar__left">
          {onBack && (
            <button className="rb-topbar__back" onClick={onBack}>
              <ChevronLeft size={18} /> 返回
            </button>
          )}
          <span className="rb-topbar__title">智能报销</span>
          <span className="rb-topbar__scenario">{SCENARIO_LABELS[scenarioType]}</span>
        </div>
      </div>
      <div className="rb-content">
        <div className="rb-content__inner">{body}</div>
      </div>
    </div>
  );
};

/** 根据识别结果生成 AI 语气的字段摘要消息。 */
function buildPreviewSummary(data: PreviewResponse): string {
  const missing = data.missing_fields?.length ?? 0;
  const conflict = data.conflict_fields?.length ?? 0;
  const low = data.low_confidence_fields?.length ?? 0;
  const auto = data.form_fields.length - missing - conflict - low;
  if (missing === 0 && conflict === 0 && low === 0) {
    return `已自动填写 ${auto} 项字段，全部就绪，请确认。`;
  }
  const parts: string[] = [`已自动填写 ${auto} 项`];
  if (missing) parts.push(`${missing} 项待补充`);
  if (low) parts.push(`${low} 项低置信度需核对`);
  if (conflict) parts.push(`${conflict} 项存在冲突`);
  return `${parts.join('，')}。请处理下方待确认项。`;
}

export default ReimbursementWorkspace;
