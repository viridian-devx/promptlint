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

  const Icon =
    toast.tone === 'error'
      ? AlertCircle
      : toast.tone === 'success'
        ? CheckCircle2
        : Info;

  const iconColor =
    toast.tone === 'error'
      ? 'text-accent-crimson'
      : toast.tone === 'success'
        ? 'text-accent-sage'
        : 'text-ink-secondary';

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 right-4 z-50 w-[min(390px,calc(100vw-2rem))] animate-panel-in"
    >
      <div className="flex items-start gap-2.5 rounded-lg border border-line-strong bg-surface-1 p-3 shadow-xl">
        <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${iconColor}`} />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-ink-primary leading-snug">
            {toast.title}
          </p>
          {toast.detail && (
            <p className="mt-1 break-words text-[11px] text-ink-muted leading-relaxed">
              {toast.detail}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss"
          className="rounded p-0.5 text-ink-muted hover:text-ink-primary"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
