/**
 * app/Toaster.tsx — Toast 渲染容器
 *
 * 全局挂载一份（见 main.tsx），订阅 app/toast 总线并渲染。
 * 视觉全部走 theme.css semantic token，不硬编码颜色/字号/圆角。
 */
import { useState, useEffect } from 'react';
import { CheckCircle2, AlertCircle, AlertTriangle, Info, X } from 'lucide-react';
import { toast, type ToastItem, type ToastType } from './toast';
import './toaster.css';

const ICON: Record<ToastType, typeof Info> = {
  success: CheckCircle2,
  error: AlertCircle,
  warning: AlertTriangle,
  info: Info,
};

export function Toaster() {
  const [items, setItems] = useState<ToastItem[]>([]);
  useEffect(() => toast.subscribe(setItems), []);

  return (
    <div className="toaster" role="status" aria-live="polite" aria-atomic="false">
      {items.map(t => {
        const Icon = ICON[t.type];
        return (
          <div key={t.id} className={`toast toast--${t.type}`}>
            <Icon size={16} className="toast__icon" />
            <span className="toast__msg">{t.message}</span>
            <button
              type="button"
              className="toast__close"
              aria-label="关闭"
              onClick={() => toast.dismiss(t.id)}
            >
              <X size={14} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
