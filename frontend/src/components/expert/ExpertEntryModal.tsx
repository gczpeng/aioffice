import { useState, useEffect, useRef } from 'react';
import { X, Upload, Loader2 } from 'lucide-react';
import type { ExtractedProfile, PersonProperties } from '../../types/expert';

interface Props {
  onClose: () => void;
  onCreateNode: (type: string, label: string, properties?: Record<string, any>) => Promise<any>;
  onCreateEdge: (source_id: string, target_id: string, type: string, properties?: Record<string, any>) => Promise<any>;
  onImport: (file: File) => Promise<any>;
}

type EntryMode = 'manual' | 'ai' | 'import';

const API_BASE = import.meta.env.VITE_API_BASE_URL || `http://${window.location.hostname}:8000`;

const PERSON_FIELDS: { key: keyof PersonProperties; label: string }[] = [
  { key: 'name', label: '姓名' },
  { key: 'title', label: '职务/职称' },
  { key: 'honors', label: '荣誉/头衔' },
  { key: 'phone', label: '联系电话' },
  { key: 'email', label: '邮箱' },
  { key: 'techDomain', label: '技术领域' },
  { key: 'techType', label: '技术类型' },
  { key: 'techDirection', label: '技术方向' },
  { key: 'researchFocus', label: '研究方向' },
  { key: 'achievements', label: '代表性成果' },
];

const ExpertEntryModal: React.FC<Props> = ({ onClose, onCreateNode, onCreateEdge, onImport }) => {
  const [mode, setMode] = useState<EntryMode>('manual');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  // Manual form state
  const [form, setForm] = useState<Record<string, string>>({ name: '' });
  const [skillsText, setSkillsText] = useState('');
  const [orgName, setOrgName] = useState('');

  // AI extraction state
  const [extracted, setExtracted] = useState<ExtractedProfile | null>(null);
  const extractedRef = useRef<ExtractedProfile | null>(null);
  const [aiText, setAiText] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  // Keep extractedRef in sync with extracted state
  useEffect(() => { extractedRef.current = extracted; }, [extracted]);

  // Import state
  const [importResult, setImportResult] = useState<any>(null);

  const handleManualSave = async () => {
    if (!form.name) return;
    setSaving(true);
    try {
      const props: Record<string, string> = {};
      for (const [k, v] of Object.entries(form)) {
        if (v && k !== 'name') props[k] = v;
      }
      const person = await onCreateNode('person', form.name, props);

      if (skillsText.trim()) {
        for (const s of skillsText.split(/[,，、]/)) {
          const skill = s.trim();
          if (skill) {
            const skillNode = await onCreateNode('skill', skill);
            await onCreateEdge(person.id, skillNode.id, 'HAS_SKILL');
          }
        }
      }

      if (orgName.trim()) {
        const orgNode = await onCreateNode('org', orgName.trim());
        await onCreateEdge(person.id, orgNode.id, 'BELONGS_TO');
      }

      onClose();
    } catch (e) {
      alert('保存失败: ' + (e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleAIUpload = async () => {
    const file = fileInputRef.current?.files?.[0];
    if (!file) return;

    setUploading(true);
    setAiText('');
    setExtracted(null);

    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch(`${API_BASE}/api/expert/ai/extract`, {
        method: 'POST',
        body: formData,
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || 'Request failed');
      }

      const reader = res.body!.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let collected = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            try {
              const data = JSON.parse(line.slice(6));
              if (data.content) collected += data.content;
              if (data.data) setExtracted(data.data);
            } catch {}
          }
        }
      }

      // Try parse from collected text if no structured data
      if (!extractedRef.current && collected) {
        try {
          let text = collected.trim();
          if (text.startsWith('```')) text = text.split('\n').slice(1).join('\n') || text;
          if (text.endsWith('```')) text = text.slice(0, -3);
          setExtracted(JSON.parse(text.trim()));
        } catch {
          setAiText(collected);
        }
      }
    } catch (e) {
      alert('提取失败: ' + (e as Error).message);
    } finally {
      setUploading(false);
    }
  };

  const handleAISave = async () => {
    if (!extracted?.person?.name) return;
    setSaving(true);
    try {
      const person = await onCreateNode('person', extracted.person.name, {
        title: extracted.person.title,
        honors: extracted.person.honors,
        phone: extracted.person.phone,
        email: extracted.person.email,
        techDomain: extracted.person.techDomain,
        techType: extracted.person.techType,
        techDirection: extracted.person.techDirection,
        researchFocus: extracted.person.researchFocus,
        achievements: extracted.person.achievements,
      });

      if (extracted.skills) {
        for (const s of extracted.skills) {
          if (s.trim()) {
            const skill = await onCreateNode('skill', s.trim());
            await onCreateEdge(person.id, skill.id, 'HAS_SKILL');
          }
        }
      }

      if (extracted.org) {
        const org = await onCreateNode('org', extracted.org);
        await onCreateEdge(person.id, org.id, 'BELONGS_TO');
      }

      if (extracted.education?.institution) {
        const edu = await onCreateNode('education', extracted.education.institution, {
          degree: extracted.education.degree,
          field: extracted.education.field,
        });
        await onCreateEdge(person.id, edu.id, 'EDUCATED_AT');
      }

      onClose();
    } catch (e) {
      alert('保存失败: ' + (e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleImportFile = async () => {
    const file = importInputRef.current?.files?.[0];
    if (!file) return;
    setSaving(true);
    try {
      const result = await onImport(file);
      setImportResult(result);
    } catch (e) {
      alert('导入失败: ' + (e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="ed-modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="ed-modal">
        <div className="ed-modal-header">
          <h2>添加专家</h2>
          <button className="ed-modal-close" onClick={onClose}><X size={20} /></button>
        </div>

        <div style={{ display: 'flex', gap: 0, borderBottom: '1px solid var(--color-border)' }}>
          {([
            ['manual', '手动录入'],
            ['ai', 'AI 提取'],
            ['import', '批量导入'],
          ] as [EntryMode, string][]).map(([m, label]) => (
            <button
              key={m}
              onClick={() => setMode(m)}
              style={{
                flex: 1, padding: '10px 0', border: 'none', background: mode === m ? 'var(--color-primary-soft)' : 'var(--color-text-inverse)',
                borderBottom: mode === m ? '2px solid var(--color-primary)' : '2px solid transparent',
                cursor: 'pointer', fontSize: 'var(--fs-body)', fontWeight: mode === m ? 600 : 400,
                color: mode === m ? 'var(--color-primary)' : 'var(--color-text-muted)',
              }}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="ed-modal-body">
          {/* Manual Entry */}
          {mode === 'manual' && (
            <div>
              {PERSON_FIELDS.map(f => (
                <div className="ed-form-group" key={f.key}>
                  <label className="ed-form-label">{f.label}</label>
                  {f.key === 'achievements' || f.key === 'researchFocus' ? (
                    <textarea
                      className="ed-form-textarea"
                      value={form[f.key] || ''}
                      onChange={e => setForm(prev => ({ ...prev, [f.key]: e.target.value }))}
                    />
                  ) : (
                    <input
                      className="ed-form-input"
                      value={form[f.key] || ''}
                      onChange={e => setForm(prev => ({ ...prev, [f.key]: e.target.value }))}
                      placeholder={f.key === 'name' ? '必填' : ''}
                    />
                  )}
                </div>
              ))}
              <div className="ed-form-group">
                <label className="ed-form-label">技能 (逗号分隔)</label>
                <input
                  className="ed-form-input"
                  value={skillsText}
                  onChange={e => setSkillsText(e.target.value)}
                  placeholder="如: 雷达隐身, 涂层设计, 仿真分析"
                />
              </div>
              <div className="ed-form-group">
                <label className="ed-form-label">所属单位</label>
                <input
                  className="ed-form-input"
                  value={orgName}
                  onChange={e => setOrgName(e.target.value)}
                />
              </div>
            </div>
          )}

          {/* AI Extract */}
          {mode === 'ai' && (
            <div>
              {!extracted && !uploading && (
                <div>
                  <div className="ed-upload-zone" onClick={() => fileInputRef.current?.click()}>
                    <Upload size={32} />
                    <p>点击上传文档（简历、简介等）</p>
                    <p style={{ fontSize: 'var(--fs-xs)' }}>AI 将自动提取专家信息</p>
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".txt,.docx,.pdf,.md"
                    style={{ display: 'none' }}
                    onChange={handleAIUpload}
                  />
                </div>
              )}
              {uploading && (
                <div style={{ textAlign: 'center', padding: 32, color: 'var(--color-text-muted)' }}>
                  <Loader2 size={32} className="spin" style={{ margin: '0 auto 12px' }} />
                  <p>AI 正在分析文档...</p>
                </div>
              )}
              {extracted && (
                <div className="ed-extracted-preview">
                  <h4>提取结果 (可编辑)</h4>
                  {PERSON_FIELDS.map(f => {
                    const val = (extracted.person as any)[f.key];
                    return val ? (
                      <div className="ed-detail-field" key={f.key}>
                        <div className="ed-detail-label">{f.label}</div>
                        <div className="ed-detail-value">{val}</div>
                      </div>
                    ) : null;
                  })}
                  {extracted.skills?.length > 0 && (
                    <div className="ed-detail-field">
                      <div className="ed-detail-label">技能</div>
                      <div className="ed-detail-value">{extracted.skills.join(', ')}</div>
                    </div>
                  )}
                  {extracted.org && (
                    <div className="ed-detail-field">
                      <div className="ed-detail-label">单位</div>
                      <div className="ed-detail-value">{extracted.org}</div>
                    </div>
                  )}
                  {extracted.education?.institution && (
                    <div className="ed-detail-field">
                      <div className="ed-detail-label">教育</div>
                      <div className="ed-detail-value">
                        {extracted.education.institution}
                        {extracted.education.degree ? ` - ${extracted.education.degree}` : ''}
                        {extracted.education.field ? ` - ${extracted.education.field}` : ''}
                      </div>
                    </div>
                  )}
                </div>
              )}
              {aiText && !extracted && (
                <div style={{ whiteSpace: 'pre-wrap', fontSize: 'var(--fs-body)', color: '#334155' }}>{aiText}</div>
              )}
            </div>
          )}

          {/* Import */}
          {mode === 'import' && (
            <div>
              <div className="ed-upload-zone" onClick={() => importInputRef.current?.click()}>
                <Upload size={32} />
                <p>点击上传 Excel 文件 (.xlsx)</p>
                <p style={{ fontSize: 'var(--fs-xs)' }}>批量导入专家信息</p>
              </div>
              <input
                ref={importInputRef}
                type="file"
                accept=".xlsx,.xls"
                style={{ display: 'none' }}
                onChange={handleImportFile}
              />
              {importResult && (
                <div className="ed-extracted-preview" style={{ marginTop: 16 }}>
                  <h4>导入结果</h4>
                  <p>成功导入: <strong>{importResult.imported}</strong> 条</p>
                  {importResult.errors?.length > 0 && (
                    <div style={{ color: 'var(--color-danger)', fontSize: 'var(--fs-xs)', marginTop: 8 }}>
                      {importResult.errors.length} 行出错
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="ed-modal-footer">
          <button className="ed-btn" onClick={onClose}>取消</button>
          {(mode === 'manual' || (mode === 'ai' && extracted)) && (
            <button
              className="ed-btn ed-btn-primary"
              onClick={mode === 'manual' ? handleManualSave : handleAISave}
              disabled={saving || (mode === 'manual' && !form.name)}
            >
              {saving ? '保存中...' : '保存'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default ExpertEntryModal;
