import { useEffect } from 'react';
import { Clock, Trash2, X } from 'lucide-react';
import { SCENARIO_META, type HistoryItem } from '../core/types';

interface HistoryDrawerProps {
  open: boolean;
  items: HistoryItem[];
  onClose: () => void;
  onSelect: (item: HistoryItem) => void;
  onDelete: (id: string) => void;
  onClearAll: () => void;
}

const SOURCE_TEXT: Record<HistoryItem['source'], string> = {
  example: '演示',
  local: '本地',
  llm: 'AI',
};

function formatTime(ts: number): string {
  const date = new Date(ts);
  return date.toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export function HistoryDrawer({
  open,
  items,
  onClose,
  onSelect,
  onDelete,
  onClearAll,
}: HistoryDrawerProps) {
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
      className="fixed inset-0 z-40 flex justify-end bg-black/50 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="历史诊断记录"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside className="flex h-full w-full max-w-md flex-col border-l border-line-strong bg-surface-1 shadow-2xl animate-panel-in">
        <div className="flex items-center justify-between border-b border-line-subtle px-5 py-4">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-emerald-500" />
            <h2 className="text-sm font-semibold text-ink-primary">
              历史记录
              <span className="ml-2 font-mono text-[11px] font-normal text-ink-muted">
                {items.length} / 10
              </span>
            </h2>
          </div>
          <div className="flex items-center gap-1">
            {items.length > 0 && (
              <button
                type="button"
                onClick={onClearAll}
                className="rounded-md px-2 py-1 text-xs text-rose-500 transition hover:bg-rose-500/10"
              >
                清空
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="关闭历史记录"
              className="rounded-md p-1.5 text-ink-muted transition hover:bg-surface-2 hover:text-ink-primary"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3">
          {items.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center px-6 text-center text-xs text-ink-muted">
              <p>暂无历史记录。</p>
              <p className="mt-1">最近 10 次本地或 AI 诊断会自动缓存在浏览器本地。</p>
            </div>
          ) : (
            <div className="space-y-2">
              {items.map((item) => {
                const scoreColor =
                  item.result.score >= 75
                    ? 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/30'
                    : item.result.score >= 50
                      ? 'text-amber-600 dark:text-amber-400 bg-amber-500/10 border-amber-500/30'
                      : 'text-rose-600 dark:text-rose-400 bg-rose-500/10 border-rose-500/30';

                return (
                  <div
                    key={item.id}
                    className="group flex items-start gap-2 rounded-lg border border-line-subtle bg-surface-2/50 p-3 transition hover:border-line-strong hover:bg-surface-2"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelect(item);
                        onClose();
                      }}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums ${scoreColor}`}
                        >
                          {item.result.score}
                        </span>
                        <span className="rounded bg-surface-3 px-1.5 py-0.5 text-[10px] font-medium text-ink-secondary">
                          {SCENARIO_META[item.scenario].shortLabel}
                        </span>
                        <span className="rounded bg-surface-3 px-1.5 py-0.5 font-mono text-[10px] text-ink-muted">
                          {SOURCE_TEXT[item.source]}
                          {item.model ? ` · ${item.model}` : ''}
                        </span>
                        <span className="ml-auto font-mono text-[10px] text-ink-muted">
                          {formatTime(item.timestamp)}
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
                      aria-label="删除此条记录"
                      className="shrink-0 rounded p-1 text-ink-muted opacity-0 transition hover:bg-rose-500/10 hover:text-rose-500 group-hover:opacity-100 focus:opacity-100"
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
