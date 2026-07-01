/**
 * app/toast.ts — 命令式 Toast 总线
 *
 * 替代全仓散落的 alert()。框架无关：维护订阅者列表，<Toaster/> 组件订阅后渲染。
 * 用法：toast.error('保存失败') / toast.success('已生成') / toast.info(...)。
 */

export type ToastType = 'info' | 'success' | 'error' | 'warning';

export interface ToastItem {
  id: number;
  type: ToastType;
  message: string;
}

type Listener = (items: ToastItem[]) => void;

let items: ToastItem[] = [];
const listeners = new Set<Listener>();
let nextId = 1;

function emit() {
  for (const l of listeners) l(items);
}

export const toast = {
  /** 弹出一条 toast，duration<=0 则常驻直至手动关闭。 */
  show(message: string, type: ToastType = 'info', duration = 3500): number {
    const id = nextId++;
    items = [...items, { id, type, message }];
    emit();
    if (duration > 0) {
      window.setTimeout(() => toast.dismiss(id), duration);
    }
    return id;
  },
  success(message: string, duration?: number) {
    return toast.show(message, 'success', duration);
  },
  error(message: string, duration = 5000) {
    return toast.show(message, 'error', duration);
  },
  warning(message: string, duration?: number) {
    return toast.show(message, 'warning', duration);
  },
  info(message: string, duration?: number) {
    return toast.show(message, 'info', duration);
  },
  dismiss(id: number) {
    if (!items.some(t => t.id === id)) return;
    items = items.filter(t => t.id !== id);
    emit();
  },
  clear() {
    if (items.length === 0) return;
    items = [];
    emit();
  },
  /** 组件订阅：立即收到当前快照，返回取消订阅函数。 */
  subscribe(listener: Listener): () => void {
    listeners.add(listener);
    listener(items);
    return () => {
      listeners.delete(listener);
    };
  },
};
