import { useEffect } from 'react';
import { Trash2, X } from 'lucide-react';
import { SCENARIO_LABELS, SOURCE_LABELS, UI_COPY } from '../core/i18n';
import type { HistoryItem, Locale } from '../core/types';

interface HistoryDrawerProps {
  locale: Locale;
  open: boolean;
  items: HistoryItem[];
  onClose: () => void;
  onSelect: (item: HistoryItem) => void;
  onDelete: (id: string) => void;
  onClearAll: () => void;
}

function formatTime(ts: number, locale: Locale): string {
  return new Date(ts).toLocaleString(locale === 'en' ? 'en-US' : 'zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export function HistoryDrawer({
  locale,
  open,
  items,
  onClose,
  onSelect,
  onDelete,
  onClearAll,
}: HistoryDrawerProps) {
  const t = UI_COPY[locale];

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-black/45 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={t.historyHeading}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside className="flex h-full w-full max-w-sm flex-col border-l border-line-strong bg-surface-1 shadow-2xl animate-panel-in">
        <div className="flex items-center justify-between border-b border-line-subtle px-5 py-3.5">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-ink-primary">
              {t.historyHeading}
            </h2>
            <span className="font-mono text-[11px] text-ink-muted tabular-nums">
              {items.length}/10
            </span>
          </div>
          <div className="flex items-center gap-1">
            {items.length > 0 && (
              <button
                type="button"
                onClick={onClearAll}
                className="rounded px-2 py-1 text-xs text-accent-crimson transition hover:bg-accent-crimson/10"
              >
                {t.clearAll}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label={t.closeCancel}
              className="rounded p-1 text-ink-muted transition hover:bg-surface-2 hover:text-ink-primary"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          {items.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center px-6 text-center text-xs text-ink-muted">
              <p>{t.historyEmpty1}</p>
              <p className="mt-1">{t.historyEmpty2}</p>
            </div>
          ) : (
            <div className="divide-y divide-line-subtle">
              {items.map((item) => {
                const scoreTone =
                  item.result.score >= 75
                    ? 'text-accent-sage'
                    : item.result.score >= 50
                      ? 'text-accent-amber'
                      : 'text-accent-crimson';

                return (
                  <div
                    key={item.id}
                    className="group flex items-start gap-2 px-5 py-3.5 transition hover:bg-surface-2/40"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelect(item);
                        onClose();
                      }}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex flex-wrap items-center gap-2 font-mono text-[10px]">
                        <span className={`font-semibold tabular-nums ${scoreTone}`}>
                          {item.result.score}
                        </span>
                        <span className="text-ink-secondary">
                          {SCENARIO_LABELS[locale][item.scenario].shortLabel}
                        </span>
                        <span className="text-ink-muted">
                          {SOURCE_LABELS[locale][item.source]}
                        </span>
                        <span className="ml-auto text-ink-muted tabular-nums">
                          {formatTime(item.timestamp, locale)}
                        </span>
                      </div>
                      <p className="mt-1.5 line-clamp-2 font-mono text-xs text-ink-primary">
                        {item.input}
                      </p>
                      <p className="mt-1 line-clamp-1 text-[11px] text-ink-muted">
                        {item.result.summary}
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => onDelete(item.id)}
                      aria-label={t.clearAll}
                      className="shrink-0 rounded p-1 text-ink-muted opacity-0 transition hover:text-accent-crimson group-hover:opacity-100 focus:opacity-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
