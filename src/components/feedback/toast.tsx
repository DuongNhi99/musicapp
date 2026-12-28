import { create } from 'zustand';
import { CheckCircle2, Info, AlertTriangle, XCircle, X } from 'lucide-react';
import { cn } from '@/utils/cn';
import { tr } from '@/i18n';

export type ToastTone = 'info' | 'success' | 'warning' | 'error';

interface ToastItem {
  id: number;
  title: string;
  description?: string;
  tone: ToastTone;
  action?: { label: string; onClick: () => void };
}

interface ToastStore {
  toasts: ToastItem[];
  push: (t: Omit<ToastItem, 'id'> & { duration?: number }) => number;
  dismiss: (id: number) => void;
}

let nextId = 1;

export const useToasts = create<ToastStore>((set, get) => ({
  toasts: [],
  push: ({ duration = 3500, ...t }) => {
    const id = nextId++;
    set({ toasts: [...get().toasts.slice(-3), { ...t, id }] });
    if (duration > 0) window.setTimeout(() => get().dismiss(id), duration);
    return id;
  },
  dismiss: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),
}));

export const toast = {
  info: (title: string, description?: string) => useToasts.getState().push({ title, description, tone: 'info' }),
  success: (title: string, description?: string) => useToasts.getState().push({ title, description, tone: 'success' }),
  warning: (title: string, description?: string) => useToasts.getState().push({ title, description, tone: 'warning', duration: 5000 }),
  error: (title: string, description?: string) => useToasts.getState().push({ title, description, tone: 'error', duration: 6000 }),
};

const ICONS = { info: Info, success: CheckCircle2, warning: AlertTriangle, error: XCircle };
const TONES = { info: 'text-blue', success: 'text-green', warning: 'text-amber', error: 'text-red' };

export function Toaster() {
  const { toasts, dismiss } = useToasts();
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 top-0 z-[90] flex flex-col items-center gap-2 p-3 pt-safe-3 sm:items-end sm:px-4">
      {toasts.map((t) => {
        const Icon = ICONS[t.tone];
        return (
          <div key={t.id} role={t.tone === 'error' ? 'alert' : 'status'} className="pointer-events-auto flex w-full max-w-sm animate-slide-up items-start gap-3 rounded-xl border border-line bg-elevated p-3 shadow-xl">
            <Icon className={cn('mt-0.5 h-5 w-5 shrink-0', TONES[t.tone])} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">{t.title}</p>
              {t.description && <p className="mt-0.5 text-xs text-muted">{t.description}</p>}
              {t.action && (
                <button type="button" className="-mb-2 mt-1 min-h-10 text-sm font-bold text-amber hover:underline" onClick={() => { t.action!.onClick(); dismiss(t.id); }}>
                  {t.action.label}
                </button>
              )}
            </div>
            <button type="button" aria-label={tr('Dismiss')} onClick={() => dismiss(t.id)} className="-m-2 grid h-10 w-10 shrink-0 place-items-center text-subtle hover:text-fg">
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
