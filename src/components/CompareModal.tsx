import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  GitCompareArrows,
  Loader2,
  Play,
  Settings2,
  X,
  XCircle,
} from 'lucide-react';
import { computeDiffMetrics, formatDeltaPercent } from '../core/diff';
import { diagnoseWithLLM, requiresApiKey } from '../core/llm';
import { runLocalDiagnosis } from '../core/localAnalyzer';
import type {
  ApiConfig,
  ApiProfile,
  CompareEntry,
  DiagnosisResult,
  Scenario,
} from '../core/types';

interface CompareModalProps {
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
  open,
  prompt,
  scenario,
  currentConfig,
  profiles,
  onClose,
  onOpenSettings,
  onAdoptResult,
}: CompareModalProps) {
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

  const toggleProfile = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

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
        label: '本地静态规则',
        model: 'heuristic-v1',
        kind: 'local',
      });
    }

    for (const id of selectedIds) {
      const p = profiles.find((item) => item.id === id);
      if (p) {
        tasks.push({
          id: p.id,
          label: p.label,
          model: p.model,
          kind: 'llm',
          config: p,
        });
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
      tasks.map((t) => ({
        profileId: t.id,
        label: t.label,
        model: t.model,
        status: 'loading',
      })),
    );

    await Promise.all(
      tasks.map(async (task) => {
        if (task.kind === 'local') {
          const started = performance.now();
          const res = runLocalDiagnosis(prompt, scenario);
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
          });
          setEntries((prev) =>
            prev.map((e) =>
              e.profileId === task.id
                ? {
                    ...e,
                    status: 'success',
                    result: resp.result,
                    usage: resp.usage,
                  }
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="compare-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col rounded-2xl border border-line-strong bg-surface-1 shadow-2xl animate-panel-in">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-line-subtle px-5 py-4">
          <div className="flex items-center gap-2.5">
            <GitCompareArrows className="h-4 w-4 text-emerald-500" />
            <div>
              <h2
                id="compare-modal-title"
                className="text-base font-semibold text-ink-primary"
              >
                多模型横向对比
              </h2>
              <p className="text-xs text-ink-muted">
                并发运行多个配置档或同端点不同模型，对比评分、压缩率与输出质量
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭对比"
            className="rounded-lg p-1.5 text-ink-muted transition hover:bg-surface-2 hover:text-ink-primary"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Controls */}
        <div className="space-y-3 border-b border-line-subtle bg-surface-2/35 px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-line-subtle bg-surface-1 px-2.5 py-1 text-xs font-medium text-ink-primary">
              <input
                type="checkbox"
                checked={includeLocal}
                onChange={(e) => setIncludeLocal(e.target.checked)}
                className="accent-emerald-500"
              />
              本地规则基线
            </label>

            {profiles.map((p) => {
              const checked = selectedIds.includes(p.id);
              return (
                <label
                  key={p.id}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition ${
                    checked
                      ? 'border-emerald-500/45 bg-emerald-500/10 text-ink-primary'
                      : 'border-line-subtle bg-surface-1 text-ink-secondary'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleProfile(p.id)}
                    className="accent-emerald-500"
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
              className="inline-flex items-center gap-1 rounded-md border border-dashed border-line-strong px-2.5 py-1 text-xs text-ink-muted transition hover:text-ink-primary"
            >
              <Settings2 className="h-3 w-3" />
              管理配置档
            </button>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <input
              type="text"
              value={extraModelsInput}
              onChange={(e) => setExtraModelsInput(e.target.value)}
              disabled={!canUseCurrentConfig}
              placeholder={
                canUseCurrentConfig
                  ? '可选：输入同端点追加对比的模型 ID（逗号分隔，如 gpt-4o-mini, deepseek-chat）'
                  : '如需调用远程模型对比，请先在「API 设置」填写 Key（当前可仅测本地基线）'
              }
              className="flex-1 rounded-lg border border-line-subtle bg-surface-1 px-3 py-1.5 font-mono text-xs text-ink-primary placeholder:text-ink-muted focus:border-emerald-500/50 focus:outline-none disabled:opacity-60"
            />
            <button
              type="button"
              disabled={running || !prompt.trim() || (!includeLocal && selectedIds.length === 0 && parsedExtraModels.length === 0)}
              onClick={() => void handleRunCompare()}
              className="inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-4 text-xs font-medium text-white transition hover:bg-emerald-500 disabled:pointer-events-none disabled:opacity-45"
            >
              {running ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Play className="h-3.5 w-3.5" />
              )}
              开始对比
            </button>
          </div>
        </div>

        {/* Comparison Grid */}
        <div className="flex-1 overflow-y-auto p-5">
          {!prompt.trim() ? (
            <div className="py-12 text-center text-sm text-ink-muted">
              左侧输入框为空，请先输入或选择一条演示样例再发起多模型对比。
            </div>
          ) : entries.length === 0 ? (
            <div className="py-12 text-center text-xs text-ink-muted">
              勾选需要参与对比的模型或本地规则基线，点击「开始对比」。
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {entries.map((entry) => {
                const metrics = entry.result
                  ? computeDiffMetrics(prompt, entry.result.optimized_concise)
                  : null;
                return (
                  <div
                    key={entry.profileId}
                    className="flex flex-col rounded-xl border border-line-subtle bg-surface-2/50 p-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="truncate text-sm font-semibold text-ink-primary">
                          {entry.label}
                        </h3>
                        <p className="truncate font-mono text-[10px] text-ink-muted">
                          {entry.model}
                        </p>
                      </div>
                      {entry.status === 'loading' && (
                        <Loader2 className="h-4 w-4 shrink-0 animate-spin text-emerald-500" />
                      )}
                      {entry.status === 'success' && (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                      )}
                      {entry.status === 'error' && (
                        <XCircle className="h-4 w-4 shrink-0 text-rose-500" />
                      )}
                    </div>

                    {entry.status === 'loading' && (
                      <div className="mt-4 space-y-2 animate-pulse">
                        <div className="h-6 w-20 rounded bg-surface-3" />
                        <div className="h-24 rounded bg-surface-3" />
                      </div>
                    )}

                    {entry.status === 'error' && (
                      <p className="mt-3 rounded-lg border border-rose-500/30 bg-rose-500/10 p-2.5 font-mono text-[11px] text-rose-700 dark:text-rose-300 break-words">
                        {entry.error}
                      </p>
                    )}

                    {entry.status === 'success' && entry.result && metrics && (
                      <div className="mt-3 flex flex-1 flex-col gap-3">
                        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                          <span className="rounded bg-surface-1 px-2 py-0.5 font-bold text-ink-primary border border-line-subtle">
                            {entry.result.score} 分
                          </span>
                          <span className="rounded bg-emerald-500/10 px-1.5 py-0.5 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25">
                            精简 {formatDeltaPercent(metrics.charDeltaPct)}
                          </span>
                          <span className="text-ink-muted">
                            {entry.result.issues.length} 问题
                          </span>
                          {entry.usage?.latencyMs !== undefined && (
                            <span className="ml-auto text-ink-muted">
                              {entry.usage.latencyMs}ms
                            </span>
                          )}
                        </div>

                        <p className="text-xs leading-relaxed text-ink-secondary">
                          {entry.result.summary}
                        </p>

                        <div className="flex-1 rounded-lg border border-line-subtle bg-surface-1 p-2.5 font-mono text-[11.5px] leading-relaxed text-ink-primary whitespace-pre-wrap break-words">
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
                          className="inline-flex h-8 w-full items-center justify-center rounded-lg border border-line-strong bg-surface-1 text-xs font-medium text-ink-primary transition hover:border-emerald-500/45 hover:bg-emerald-500/10"
                        >
                          采用此结果到主面板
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
