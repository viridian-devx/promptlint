import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Loader2,
  Play,
  Settings2,
  X,
  XCircle,
} from 'lucide-react';
import { computeDiffMetrics, formatDeltaPercent } from '../core/diff';
import { UI_COPY } from '../core/i18n';
import { diagnoseWithLLM, requiresApiKey } from '../core/llm';
import { runLocalDiagnosis } from '../core/localAnalyzer';
import type {
  ApiConfig,
  ApiProfile,
  CompareEntry,
  DiagnosisResult,
  Locale,
  Scenario,
} from '../core/types';

interface CompareModalProps {
  locale: Locale;
  open: boolean;
  prompt: string;
  scenario: Scenario;
  currentConfig: ApiConfig;
  profiles: ApiProfile[];
  onClose: () => void;
  onOpenSettings: () => void;
  onAdoptResult: (result: DiagnosisResult, model: string, source: 'llm' | 'local') => void;
}

export function CompareModal({
  locale,
  open,
  prompt,
  scenario,
  currentConfig,
  profiles,
  onClose,
  onOpenSettings,
  onAdoptResult,
}: CompareModalProps) {
  const t = UI_COPY[locale];
  const [includeLocal, setIncludeLocal] = useState(true);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [extraModelsInput, setExtraModelsInput] = useState('');
  const [running, setRunning] = useState(false);
  const [entries, setEntries] = useState<CompareEntry[]>([]);

  useEffect(() => {
    if (open) {
      setSelectedIds(profiles.slice(0, 3).map((p) => p.id));
    }
  }, [open, profiles]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const parsedExtraModels = useMemo(
    () =>
      extraModelsInput
        .split(/[,，\n]/)
        .map((m) => m.trim())
        .filter(Boolean)
        .slice(0, 3),
    [extraModelsInput],
  );

  if (!open) return null;

  const canUseCurrentConfig =
    Boolean(currentConfig.baseUrl.trim()) &&
    (!requiresApiKey(currentConfig) || Boolean(currentConfig.apiKey.trim()));

  const handleRunCompare = async () => {
    if (!prompt.trim()) return;

    const tasks: Array<{
      id: string;
      label: string;
      model: string;
      kind: 'local' | 'llm';
      config?: ApiConfig;
    }> = [];

    if (includeLocal) {
      tasks.push({
        id: 'local-baseline',
        label: t.localBaseline,
        model: 'native-v2',
        kind: 'local',
      });
    }

    for (const id of selectedIds) {
      const p = profiles.find((item) => item.id === id);
      if (p) {
        tasks.push({ id: p.id, label: p.label, model: p.model, kind: 'llm', config: p });
      }
    }

    for (const modelId of parsedExtraModels) {
      if (!canUseCurrentConfig) continue;
      tasks.push({
        id: `extra-${modelId}`,
        label: modelId,
        model: modelId,
        kind: 'llm',
        config: { ...currentConfig, model: modelId },
      });
    }

    if (tasks.length === 0) return;

    setRunning(true);
    setEntries(
      tasks.map((tk) => ({
        profileId: tk.id,
        label: tk.label,
        model: tk.model,
        status: 'loading',
      })),
    );

    await Promise.all(
      tasks.map(async (task) => {
        if (task.kind === 'local') {
          const started = performance.now();
          const res = runLocalDiagnosis(prompt, scenario, locale);
          const latencyMs = Math.round(performance.now() - started);
          setEntries((prev) =>
            prev.map((e) =>
              e.profileId === task.id
                ? { ...e, status: 'success', result: res, usage: { latencyMs } }
                : e,
            ),
          );
          return;
        }

        try {
          const resp = await diagnoseWithLLM({
            prompt,
            scenario,
            config: task.config!,
            locale,
          });
          setEntries((prev) =>
            prev.map((e) =>
              e.profileId === task.id
                ? { ...e, status: 'success', result: resp.result, usage: resp.usage }
                : e,
            ),
          );
        } catch (err) {
          setEntries((prev) =>
            prev.map((e) =>
              e.profileId === task.id
                ? {
                    ...e,
                    status: 'error',
                    error: err instanceof Error ? err.message : String(err),
                  }
                : e,
            ),
          );
        }
      }),
    );

    setRunning(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="compare-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col rounded-2xl border border-line-strong bg-surface-1 shadow-2xl animate-panel-in">
        <div className="flex items-start justify-between border-b border-line-subtle px-5 py-4">
          <div>
            <h2
              id="compare-modal-title"
              className="text-sm font-semibold text-ink-primary"
            >
              {t.compareHeading}
            </h2>
            <p className="mt-0.5 text-xs text-ink-muted">{t.compareSub}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.closeCancel}
            className="rounded p-1 text-ink-muted transition hover:bg-surface-2 hover:text-ink-primary"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 border-b border-line-subtle bg-surface-2/35 px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-line-subtle bg-surface-1 px-2.5 py-1 text-xs font-medium text-ink-primary">
              <input
                type="checkbox"
                checked={includeLocal}
                onChange={(e) => setIncludeLocal(e.target.checked)}
                className="accent-zinc-500"
              />
              {t.localBaseline}
            </label>

            {profiles.map((p) => {
              const checked = selectedIds.includes(p.id);
              return (
                <label
                  key={p.id}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs transition ${
                    checked
                      ? 'border-ink-primary/35 bg-surface-1 font-medium text-ink-primary'
                      : 'border-line-subtle text-ink-secondary'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() =>
                      setSelectedIds((prev) =>
                        prev.includes(p.id)
                          ? prev.filter((x) => x !== p.id)
                          : [...prev, p.id],
                      )
                    }
                    className="accent-zinc-500"
                  />
                  <span>{p.label}</span>
                  <span className="font-mono text-[10px] text-ink-muted">{p.model}</span>
                </label>
              );
            })}

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenSettings();
              }}
              className="inline-flex items-center gap-1 rounded-md border border-dashed border-line-strong px-2.5 py-1 text-xs text-ink-muted hover:text-ink-primary"
            >
              <Settings2 className="h-3 w-3" />
              {t.manageProfiles}
            </button>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={extraModelsInput}
              onChange={(e) => setExtraModelsInput(e.target.value)}
              disabled={!canUseCurrentConfig}
              placeholder={
                canUseCurrentConfig ? t.extraModelsPlaceholder : t.extraModelsDisabled
              }
              className="flex-1 rounded-md border border-line-subtle bg-surface-1 px-3 py-1.5 font-mono text-xs text-ink-primary placeholder:text-ink-muted focus:border-line-strong focus:outline-none disabled:opacity-60"
            />
            <button
              type="button"
              disabled={
                running ||
                !prompt.trim() ||
                (!includeLocal && selectedIds.length === 0 && parsedExtraModels.length === 0)
              }
              onClick={() => void handleRunCompare()}
              className="inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-brand px-4 text-xs font-medium text-white shadow-brand transition hover:bg-brand-hover disabled:opacity-40"
            >
              {running ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Play className="h-3.5 w-3.5" />
              )}
              {t.startCompare}
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {!prompt.trim() ? (
            <p className="py-12 text-center text-xs text-ink-muted">
              {t.compareEmptyInput}
            </p>
          ) : entries.length === 0 ? (
            <p className="py-12 text-center text-xs text-ink-muted">{t.compareIdle}</p>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {entries.map((entry) => {
                const metrics = entry.result
                  ? computeDiffMetrics(prompt, entry.result.optimized_concise)
                  : null;
                return (
                  <div
                    key={entry.profileId}
                    className="flex flex-col rounded-lg border border-line-subtle bg-surface-2/35 p-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="truncate text-xs font-semibold text-ink-primary">
                          {entry.label}
                        </h3>
                        <p className="truncate font-mono text-[10px] text-ink-muted">
                          {entry.model}
                        </p>
                      </div>
                      {entry.status === 'loading' && (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-ink-muted" />
                      )}
                      {entry.status === 'success' && (
                        <CheckCircle2 className="h-3.5 w-3.5 text-accent-sage" />
                      )}
                      {entry.status === 'error' && (
                        <XCircle className="h-3.5 w-3.5 text-accent-crimson" />
                      )}
                    </div>

                    {entry.status === 'error' && (
                      <p className="mt-3 rounded border border-accent-crimson/30 bg-accent-crimson/10 p-2 font-mono text-[11px] text-accent-crimson break-words">
                        {entry.error}
                      </p>
                    )}

                    {entry.status === 'success' && entry.result && metrics && (
                      <div className="mt-3 flex flex-1 flex-col gap-2.5">
                        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                          <span className="font-semibold text-ink-primary tabular-nums">
                            {entry.result.score} {t.scoreUnit}
                          </span>
                          <span className="text-accent-sage tabular-nums">
                            {t.compressed} {formatDeltaPercent(metrics.charDeltaPct)}
                          </span>
                          <span className="text-ink-muted">
                            {t.issuesCount(entry.result.issues.length)}
                          </span>
                          {entry.usage?.latencyMs !== undefined && (
                            <span className="ml-auto text-ink-muted tabular-nums">
                              {entry.usage.latencyMs}ms
                            </span>
                          )}
                        </div>
                        <p className="text-xs leading-relaxed text-ink-secondary">
                          {entry.result.summary}
                        </p>
                        <div className="flex-1 rounded border border-line-subtle bg-surface-1 p-2.5 font-mono text-[11.5px] leading-relaxed text-ink-primary whitespace-pre-wrap break-words">
                          {entry.result.optimized_concise}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            onAdoptResult(
                              entry.result!,
                              entry.model,
                              entry.profileId === 'local-baseline' ? 'local' : 'llm',
                            );
                            onClose();
                          }}
                          className="inline-flex h-7 w-full items-center justify-center rounded border border-line-strong bg-surface-1 text-[11px] font-medium text-ink-primary transition hover:bg-surface-2"
                        >
                          {t.adoptResult}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
