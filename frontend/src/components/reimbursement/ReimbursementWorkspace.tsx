import { useState, useEffect } from 'react';
import { ChevronLeft, Loader2 } from 'lucide-react';
import '../../styles/reimbursement.css';
import type {
  ReimbursementStage,
  ReimbursementScenarioType,
  Template,
  Material,
  PreviewResponse,
  FormField,
  GenerateResponse,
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
import ReimbursementStatusBar from './ReimbursementStatusBar';
import TemplateMatchPanel from './TemplateMatchPanel';
import MaterialUploadPanel from './MaterialUploadPanel';
import FieldReviewPanel from './FieldReviewPanel';
import GenerateResultPanel from './GenerateResultPanel';

interface Props {
  onBack: () => void;
}

/** 智能报销工作台 —— 状态机驱动渲染，串联 选模板→传材料→预览→确认→生成 全流程。 */
const ReimbursementWorkspace: React.FC<Props> = ({ onBack }) => {
  const [stage, setStage] = useState<ReimbursementStage>('intent_confirmed');
  const [scenarioType, setScenarioType] = useState<ReimbursementScenarioType>('travel');
  const [taskId, setTaskId] = useState<number | null>(null);

  const [templates, setTemplates] = useState<Template[]>([]);
  const [selectedTemplateIds, setSelectedTemplateIds] = useState<number[]>([]);
  const [loadingTemplates, setLoadingTemplates] = useState(false);

  const [materials, setMaterials] = useState<Material[]>([]);
  const [uploading, setUploading] = useState(false);
  const [previewing, setPreviewing] = useState(false);

  const [previewData, setPreviewData] = useState<PreviewResponse | null>(null);
  const [formFields, setFormFields] = useState<FormField[]>([]);

  const [generateResult, setGenerateResult] = useState<GenerateResponse | null>(null);
  const [confirming, setConfirming] = useState(false);

  const [error, setError] = useState<string | undefined>(undefined);

  // 场景变化 → 加载模板并默认全选
  useEffect(() => {
    let cancelled = false;
    setLoadingTemplates(true);
    setError(undefined);
    getTemplates(scenarioType)
      .then((list) => {
        if (cancelled) return;
        setTemplates(list);
        setSelectedTemplateIds(list.map((t) => t.id));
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
  }, [scenarioType]);

  const handleScenarioChange = (s: ReimbursementScenarioType) => {
    setScenarioType(s);
    setError(undefined);
  };

  const handleToggleTemplate = (id: number) => {
    setSelectedTemplateIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  // 创建任务，进入上传材料阶段
  const handleNext = async () => {
    if (selectedTemplateIds.length === 0) return;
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

  const handleUpload = async (files: File[]) => {
    setUploading(true);
    setError(undefined);
    try {
      const newMats = await uploadMaterials({ taskId: taskId ?? undefined, files });
      setMaterials((prev) => [...prev, ...newMats]);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setUploading(false);
    }
  };

  // OCR + LLM 识别预览
  const handlePreview = async () => {
    if (materials.length === 0) return;
    setPreviewing(true);
    setError(undefined);
    try {
      const data = await previewReimbursement({
        user_id: 1,
        task_id: taskId ?? undefined,
        scenario_type: scenarioType,
        template_ids: selectedTemplateIds,
        material_ids: materials.map((m) => m.id),
      });
      setPreviewData(data);
      setFormFields(data.form_fields);
      setStage('field_preview');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setPreviewing(false);
    }
  };

  const handleFieldChange = (key: string, value: string) => {
    setFormFields((prev) =>
      prev.map((f) => (f.field_key === key ? { ...f, value, status: 'modified' } : f)),
    );
  };

  // 确认字段 → 生成文档（confirm + generate 串联）
  const handleConfirm = async () => {
    if (!taskId) return;
    setConfirming(true);
    setError(undefined);
    try {
      await confirmFields({ task_id: taskId, form_fields: formFields });
      const result = await generateReimbursement({
        task_id: taskId,
        template_ids: selectedTemplateIds,
        form_fields: formFields,
      });
      setGenerateResult(result);
      setStage('generated');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setConfirming(false);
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

  const handleReset = () => {
    setTaskId(null);
    setMaterials([]);
    setPreviewData(null);
    setFormFields([]);
    setGenerateResult(null);
    setError(undefined);
    setSelectedTemplateIds(templates.map((t) => t.id));
    setStage('intent_confirmed');
  };

  return (
    <div className="rb-page">
      <div className="rb-topbar">
        <div className="rb-topbar__left">
          <button className="rb-topbar__back" onClick={onBack}>
            <ChevronLeft size={18} /> 返回
          </button>
          <span className="rb-topbar__title">智能报销</span>
          <span className="rb-topbar__scenario">{SCENARIO_LABELS[scenarioType]}</span>
        </div>
      </div>

      <div className="rb-content">
        <div className="rb-content__inner">
          <ReimbursementStatusBar stage={stage} />

          {error && <div className="rb-error-box">{error}</div>}

          {stage === 'intent_confirmed' && (
            <TemplateMatchPanel
              scenarioType={scenarioType}
              onScenarioChange={handleScenarioChange}
              templates={templates}
              selectedIds={selectedTemplateIds}
              onToggle={handleToggleTemplate}
              loadingTemplates={loadingTemplates}
              onNext={handleNext}
            />
          )}

          {stage === 'template_selected' && (
            <>
              {previewing && (
                <div className="rb-loading">
                  <Loader2 className="rb-spin" size={18} /> 正在识别材料…
                </div>
              )}
              <MaterialUploadPanel
                materials={materials}
                onUpload={handleUpload}
                uploading={uploading}
                onPreview={handlePreview}
                onBack={() => setStage('intent_confirmed')}
              />
            </>
          )}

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

          {stage === 'generated' && generateResult && (
            <GenerateResultPanel
              result={generateResult}
              onDownload={handleDownload}
              onBack={() => {
                setGenerateResult(null);
                setStage('field_preview');
              }}
              onReset={handleReset}
            />
          )}
        </div>
      </div>
    </div>
  );
};

export default ReimbursementWorkspace;
