import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

export type ToastTone = 'error' | 'success' | 'info';

export interface ToastMessage {
  id: number;
  tone: ToastTone;
  title: string;
  detail?: string;
}

interface ToastProps {
  toast: ToastMessage | null;
  onDismiss: () => void;
}

export function Toast({ toast, onDismiss }: ToastProps) {
  if (!toast) return null;

  const toneStyles: Record<ToastTone, string> = {
    error:
      'border-rose-500/35 bg-rose-50 text-rose-900 dark:bg-[#1b1113] dark:text-rose-100',
    success:
      'border-emerald-500/35 bg-emerald-50 text-emerald-900 dark:bg-[#0f1916] dark:text-emerald-100',
    info:
      'border-sky-500/35 bg-sky-50 text-sky-900 dark:bg-[#10161d] dark:text-sky-100',
  };

  const Icon =
    toast.tone === 'error'
      ? AlertCircle
      : toast.tone === 'success'
        ? CheckCircle2
        : Info;

  const iconColor =
    toast.tone === 'error'
      ? 'text-rose-500 dark:text-rose-400'
      : toast.tone === 'success'
        ? 'text-emerald-600 dark:text-emerald-400'
        : 'text-sky-600 dark:text-sky-400';

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 right-4 z-50 w-[min(420px,calc(100vw-2rem))] animate-panel-in"
    >
      <div
        className={`flex items-start gap-3 rounded-xl border p-3.5 shadow-2xl shadow-black/25 backdrop-blur-md ${toneStyles[toast.tone]}`}
      >
        <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${iconColor}`} />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium leading-snug">{toast.title}</p>
          {toast.detail && (
            <p className="mt-1 break-words font-mono text-xs opacity-80 leading-relaxed">
              {toast.detail}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="关闭提示"
          className="rounded-md p-0.5 opacity-60 transition hover:opacity-100"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
