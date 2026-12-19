import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  Columns2,
  Copy,
  Download,
  FileText,
  RotateCcw,
  Rows3,
  Send,
  TriangleAlert,
} from 'lucide-react';
import {
  computeDiff,
  computeDiffMetrics,
  formatDeltaPercent,
} from '../core/diff';
import { buildMarkdownReport, downloadMarkdownFile } from '../core/export';
import { UI_COPY } from '../core/i18n';
import type {
  AnalysisSource,
  DiagnosisResult,
  DiffGranularity,
  DiffLayout,
  DiffTarget,
  Locale,
  OutputTab,
  Scenario,
} from '../core/types';

interface OutputPanelProps {
  locale: Locale;
  originalInput: string;
  scenario: Scenario;
  source: AnalysisSource | null;
  model?: string;
  result: DiagnosisResult | null;
  onApplyToInput: (text: string) => void;
  onCopyMetaPrompt: () => void;
  onNotify: (title: string, detail?: string) => void;
}

export function OutputPanel({
  locale,
  originalInput,
  scenario,
  source,
  model,
  result,
  onApplyToInput,
  onCopyMetaPrompt,
  onNotify,
}: OutputPanelProps) {
  const t = UI_COPY[locale];
  const [activeTab, setActiveTab] = useState<OutputTab>('concise');
  const [diffTarget, setDiffTarget] = useState<DiffTarget>('concise');
  const [diffGranularity, setDiffGranularity] = useState<DiffGranularity>(
    locale === 'en' ? 'word' : 'char',
  );
  const [diffLayout, setDiffLayout] = useState<DiffLayout>('unified');
  const [copiedKey, setCopiedKey] = useState<'main' | 'md' | null>(null);

  const conciseMetrics = useMemo(
    () => (result ? computeDiffMetrics(originalInput, result.optimized_concise) : null),
    [originalInput, result],
  );
  const strictMetrics = useMemo(
    () => (result ? computeDiffMetrics(originalInput, result.optimized_strict) : null),
    [originalInput, result],
  );

  const currentText = useMemo(() => {
    if (!result) return '';
    if (activeTab === 'concise') return result.optimized_concise;
    if (activeTab === 'strict') return result.optimized_strict;
    return diffTarget === 'concise' ? result.optimized_concise : result.optimized_strict;
  }, [activeTab, diffTarget, result]);

  const activeMetrics = useMemo(() => {
    if (!result) return null;
    if (activeTab === 'concise') return conciseMetrics;
    if (activeTab === 'strict') return strictMetrics;
    return diffTarget === 'concise' ? conciseMetrics : strictMetrics;
  }, [activeTab, diffTarget, conciseMetrics, strictMetrics, result]);

  const diffChanges = useMemo(() => {
    if (!result || activeTab !== 'diff') return [];
    const targetText =
      diffTarget === 'concise' ? result.optimized_concise : result.optimized_strict;
    return computeDiff(originalInput, targetText, diffGranularity);
  }, [activeTab, diffGranularity, diffTarget, originalInput, result]);

  if (!result || !source || !activeMetrics) {
    return null;
  }

  const handleCopy = async (text: string, key: 'main' | 'md', label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      onNotify(t.toasts.copiedItem(label));
      window.setTimeout(() => setCopiedKey(null), 1500);
    } catch {
      onNotify(t.toasts.copyFailed, t.toasts.copyFailedDetail);
    }
  };

  const handleExportMarkdown = () => {
    const md = buildMarkdownReport({
      input: originalInput,
      scenario,
      source,
      model,
      locale,
      result,
    });
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    const filename = `promptlint-${stamp}.md`;
    downloadMarkdownFile(filename, md);
    onNotify(t.toasts.exportedMd, filename);
  };

  const handleCopyMarkdown = () => {
    const md = buildMarkdownReport({
      input: originalInput,
      scenario,
      source,
      model,
      locale,
      result,
    });
    void handleCopy(md, 'md', ' Markdown');
  };

  const deltaTone =
    activeMetrics.charDeltaPct < 0
      ? 'text-accent-sage'
      : activeMetrics.charDeltaPct > 0
        ? 'text-accent-amber'
        : 'text-ink-secondary';

  const tabs: Array<{ id: OutputTab; label: string; hint?: string }> = [
    {
      id: 'concise',
      label: t.tabConcise,
      hint: conciseMetrics ? formatDeltaPercent(conciseMetrics.charDeltaPct) : undefined,
    },
    {
      id: 'strict',
      label: t.tabStrict,
      hint: strictMetrics ? formatDeltaPercent(strictMetrics.charDeltaPct) : undefined,
    },
    {
      id: 'diff',
      label: t.tabDiff,
    },
  ];

  return (
    <section className="animate-panel-in flex flex-1 flex-col">
      {/* Single-row clean underline Tab Bar + tight Utility Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line-subtle px-4 sm:px-6">
        <div className="flex items-center gap-5" role="tablist">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`relative inline-flex items-center gap-1.5 py-3 text-xs transition ${
                  active
                    ? 'font-medium text-ink-primary'
                    : 'text-ink-muted hover:text-ink-primary'
                }`}
              >
                <span>{tab.label}</span>
                {tab.hint && (
                  <span
                    className={`font-mono text-[10px] tabular-nums ${
                      tab.hint.startsWith('-') ? 'text-accent-sage' : 'text-ink-muted'
                    }`}
                  >
                    {tab.hint}
                  </span>
                )}
                {active && (
                  <span className="absolute inset-x-0 bottom-0 h-[1.5px] bg-ink-primary" />
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1 py-1.5">
          <button
            type="button"
            onClick={onCopyMetaPrompt}
            title={t.copyWebAiTitle}
            className="inline-flex h-7 items-center gap-1 rounded px-2 text-[11px] text-ink-secondary transition hover:bg-surface-2 hover:text-ink-primary"
          >
            <Send className="h-3 w-3" />
            <span className="hidden md:inline">{t.sendWebAi}</span>
          </button>

          <button
            type="button"
            onClick={() => onApplyToInput(currentText)}
            title={t.applyBackTitle}
            className="inline-flex h-7 items-center gap-1 rounded px-2 text-[11px] text-ink-secondary transition hover:bg-surface-2 hover:text-ink-primary"
          >
            <RotateCcw className="h-3 w-3" />
            <span className="hidden md:inline">{t.applyBack}</span>
          </button>

          <button
            type="button"
            onClick={handleCopyMarkdown}
            title={t.copyMdTitle}
            className="inline-flex h-7 items-center gap-1 rounded px-2 text-[11px] text-ink-secondary transition hover:bg-surface-2 hover:text-ink-primary"
          >
            {copiedKey === 'md' ? (
              <Check className="h-3 w-3 text-accent-sage" />
            ) : (
              <FileText className="h-3 w-3" />
            )}
            <span className="hidden lg:inline">{t.copyMd}</span>
          </button>

          <button
            type="button"
            onClick={handleExportMarkdown}
            title={t.exportMdTitle}
            className="inline-flex h-7 items-center gap-1 rounded px-2 text-[11px] text-ink-secondary transition hover:bg-surface-2 hover:text-ink-primary"
          >
            <Download className="h-3 w-3" />
            <span className="hidden lg:inline">{t.exportMd}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              void handleCopy(
                currentText,
                'main',
                activeTab === 'strict' || (activeTab === 'diff' && diffTarget === 'strict')
                  ? t.tabStrict
                  : t.tabConcise,
              )
            }
            className="ml-1 inline-flex h-7 items-center gap-1 rounded-md bg-ink-primary px-2.5 text-[11px] font-medium text-surface-1 transition hover:opacity-90"
          >
            {copiedKey === 'main' ? (
              <Check className="h-3 w-3" />
            ) : (
              <Copy className="h-3 w-3" />
            )}
            {copiedKey === 'main' ? t.copied : t.copy}
          </button>
        </div>
      </div>

      {/* Metrics Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line-subtle bg-surface-2/35 px-4 py-2 font-mono text-[11px] text-ink-muted sm:px-6 tabular-nums">
        <div className="flex flex-wrap items-center gap-2">
          <span>
            {t.origLabel} <strong className="text-ink-primary">{activeMetrics.originalChars}</strong> {t.chars}
          </span>
          <ArrowRight className="h-3 w-3 opacity-50" />
          <span>
            {t.optLabel} <strong className="text-ink-primary">{activeMetrics.optimizedChars}</strong> {t.chars}
          </span>
          <span className={`font-semibold ${deltaTone}`}>
            {formatDeltaPercent(activeMetrics.charDeltaPct)}
          </span>
        </div>

        <div>
          ~{activeMetrics.originalTokens} → {activeMetrics.optimizedTokens} {t.estTokens}{' '}
          <span className="opacity-70">
            ({formatDeltaPercent(activeMetrics.tokenDeltaPct)})
          </span>
        </div>
      </div>

      {/* Placeholder preservation alert */}
      {activeMetrics.missingPlaceholders.length > 0 && (
        <div className="mx-4 mt-4 flex items-start gap-2 rounded-md border border-accent-amber/30 bg-accent-amber/[0.08] px-3 py-2 text-xs text-accent-amber sm:mx-6">
          <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <div>
            {t.placeholderWarn}{' '}
            <code className="font-mono font-medium">
              {activeMetrics.missingPlaceholders.join(', ')}
            </code>
          </div>
        </div>
      )}

      {/* Content Area */}
      <div className="px-4 py-5 sm:px-6">
        {activeTab === 'diff' ? (
          <div className="space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[11px]">
                <span className="text-ink-muted">{t.diffTarget}:</span>
                <button
                  type="button"
                  onClick={() => setDiffTarget('concise')}
                  className={`rounded px-2 py-0.5 transition ${
                    diffTarget === 'concise'
                      ? 'bg-surface-2 font-medium text-ink-primary'
                      : 'text-ink-muted hover:text-ink-primary'
                  }`}
                >
                  {t.diffConcise} ({formatDeltaPercent(conciseMetrics?.charDeltaPct ?? 0)})
                </button>
                <button
                  type="button"
                  onClick={() => setDiffTarget('strict')}
                  className={`rounded px-2 py-0.5 transition ${
                    diffTarget === 'strict'
                      ? 'bg-surface-2 font-medium text-ink-primary'
                      : 'text-ink-muted hover:text-ink-primary'
                  }`}
                >
                  {t.diffStrict} ({formatDeltaPercent(strictMetrics?.charDeltaPct ?? 0)})
                </button>
              </div>

              <div className="flex items-center gap-2">
                <div className="inline-flex rounded border border-line-subtle p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setDiffGranularity('word')}
                    className={`rounded px-1.5 py-0.5 transition ${
                      diffGranularity === 'word'
                        ? 'bg-surface-2 font-medium text-ink-primary'
                        : 'text-ink-muted'
                    }`}
                  >
                    {t.granWord}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDiffGranularity('char')}
                    className={`rounded px-1.5 py-0.5 transition ${
                      diffGranularity === 'char'
                        ? 'bg-surface-2 font-medium text-ink-primary'
                        : 'text-ink-muted'
                    }`}
                  >
                    {t.granChar}
                  </button>
                </div>

                <div className="inline-flex rounded border border-line-subtle p-0.5">
                  <button
                    type="button"
                    onClick={() => setDiffLayout('unified')}
                    title={t.layoutUnified}
                    className={`rounded p-1 transition ${
                      diffLayout === 'unified'
                        ? 'bg-surface-2 text-ink-primary'
                        : 'text-ink-muted'
                    }`}
                  >
                    <Rows3 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDiffLayout('split')}
                    title={t.layoutSplit}
                    className={`rounded p-1 transition ${
                      diffLayout === 'split'
                        ? 'bg-surface-2 text-ink-primary'
                        : 'text-ink-muted'
                    }`}
                  >
                    <Columns2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {diffLayout === 'unified' ? (
              <div className="rounded-lg border border-line-subtle bg-surface-2/45 p-4 font-mono text-[13px] leading-[1.85] text-ink-primary whitespace-pre-wrap break-words">
                {diffChanges.map((part, idx) => {
                  if (part.added) {
                    return (
                      <span key={idx} className="diff-add">
                        {part.value}
                      </span>
                    );
                  }
                  if (part.removed) {
                    return (
                      <span key={idx} className="diff-remove">
                        {part.value}
                      </span>
                    );
                  }
                  return <span key={idx}>{part.value}</span>;
                })}
              </div>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                <div className="rounded-lg border border-line-subtle bg-surface-2/45 p-4">
                  <div className="mb-2 flex items-center justify-between font-mono text-[10px] tracking-wider text-ink-muted">
                    <span>{t.originalPromptCap}</span>
                    <span>{activeMetrics.originalChars}</span>
                  </div>
                  <div className="font-mono text-[12.5px] leading-[1.8] text-ink-primary whitespace-pre-wrap break-words">
                    {diffChanges
                      .filter((p) => !p.added)
                      .map((part, idx) =>
                        part.removed ? (
                          <span key={idx} className="diff-remove">
                            {part.value}
                          </span>
                        ) : (
                          <span key={idx}>{part.value}</span>
                        ),
                      )}
                  </div>
                </div>

                <div className="rounded-lg border border-line-subtle bg-surface-2/45 p-4">
                  <div className="mb-2 flex items-center justify-between font-mono text-[10px] tracking-wider text-ink-muted">
                    <span>{diffTarget === 'concise' ? t.conciseCap : t.strictCap}</span>
                    <span>{activeMetrics.optimizedChars}</span>
                  </div>
                  <div className="font-mono text-[12.5px] leading-[1.8] text-ink-primary whitespace-pre-wrap break-words">
                    {diffChanges
                      .filter((p) => !p.removed)
                      .map((part, idx) =>
                        part.added ? (
                          <span key={idx} className="diff-add">
                            {part.value}
                          </span>
                        ) : (
                          <span key={idx}>{part.value}</span>
                        ),
                      )}
                  </div>
                </div>
              </div>
            )}

            <div className="flex items-center gap-4 text-[11px] text-ink-muted">
              <span className="inline-flex items-center gap-1.5">
                <span className="diff-remove px-1.5 font-mono text-[10px]">−</span>
                {t.diffRemovedLabel}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="diff-add px-1.5 font-mono text-[10px]">+</span>
                {t.diffAddedLabel}
              </span>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-xs text-ink-muted">
              {activeTab === 'concise' ? t.conciseHint : t.strictHint}
            </p>
            <pre className="overflow-x-auto rounded-lg border border-line-subtle bg-surface-2/45 p-4 font-mono text-[13px] leading-[1.8] text-ink-primary whitespace-pre-wrap break-words">
              {currentText}
            </pre>
          </div>
        )}
      </div>
    </section>
  );
}
