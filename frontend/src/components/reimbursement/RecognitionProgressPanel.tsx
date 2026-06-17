import { useEffect, useState } from 'react';
import { Check, Loader2 } from 'lucide-react';

const STEPS = ['材料分类', 'OCR 文本识别', '报销字段抽取', '个人档案字段合并'];

/** AI 处理过程展示（recognizing 阶段）—— 后端无流式进度，前端按固定节奏本地模拟逐步点亮。 */
const RecognitionProgressPanel: React.FC = () => {
  const [done, setDone] = useState(0);

  useEffect(() => {
    setDone(0);
    const timers = STEPS.map((_, i) => window.setTimeout(() => setDone(i + 1), (i + 1) * 450));
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, []);

  return (
    <div className="rb-panel rb-recognition">
      <h3 className="rb-panel__title">
        <Loader2 className="rb-spin" size={18} /> AI 正在处理
      </h3>
      <ul className="rb-recognition__list">
        {STEPS.map((s, i) => (
          <li
            key={s}
            className={`rb-recognition__item ${i < done ? 'is-done' : ''} ${i === done ? 'is-active' : ''}`}
          >
            <span className="rb-recognition__dot">
              {i < done ? <Check size={13} /> : i === done ? <Loader2 className="rb-spin" size={13} /> : i + 1}
            </span>
            {s}
          </li>
        ))}
      </ul>
    </div>
  );
};

export default RecognitionProgressPanel;
