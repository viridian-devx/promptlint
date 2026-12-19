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
  Sparkles,
  TriangleAlert,
  Wand2,
} from 'lucide-react';
import {
  computeDiff,
  computeDiffMetrics,
  formatDeltaPercent,
} from '../core/diff';
import { buildMarkdownReport, downloadMarkdownFile } from '../core/export';
import { canFixIssue, getFixLabel } from '../core/fixer';
import { ISSUE_LABELS, SOURCE_LABELS, UI_COPY } from '../core/i18n';
import {
  ISSUE_TYPE_STYLE,
  type AnalysisSource,
  type AnalysisUsage,
  type DiagnosisResult,
  type DiffGranularity,
  type DiffLayout,
  type DiffTarget,
  type IssueType,
  type Locale,
  type OutputTab,
  type PromptIssue,
  type Scenario,
} from '../core/types';

interface InspectorPanelProps {
  locale: Locale;
  originalInput: string;
  scenario: Scenario;
  source: AnalysisSource | null;
  model?: string;
  usage?: AnalysisUsage;
  result: DiagnosisResult | null;
  isLoading: boolean;
  activeTab: OutputTab;
  onTabChange: (tab: OutputTab) => void;
  onQuoteHover: (quote: string | null) => void;
  onFixIssue: (issue: PromptIssue) => void;
  onFixAll: () => void;
  fixableCount: number;
  onApplyToInput: (text: string) => void;
  onCopyMetaPrompt: () => void;
  onNotify: (title: string, detail?: string) => void;
}

function ScoreRing({ score }: { score: number }) {
  const size = 68;
  const stroke = 5.5;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, score));
  const offset = circumference * (1 - clamped / 100);

  const colorVar =
    clamped >= 75
      ? 'rgb(var(--accent-sage))'
      : clamped >= 50
        ? 'rgb(var(--accent-amber))'
        : 'rgb(var(--accent-crimson))';

  const textClass =
    clamped >= 75
      ? 'text-accent-sage'
      : clamped >= 50
        ? 'text-accent-amber'
        : 'text-accent-crimson';

  return (
    <div className="relative flex h-[68px] w-[68px] shrink-0 items-center justify-center">
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgb(var(--surface-3))"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={colorVar}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 480ms cubic-bezier(0.22, 1, 0.36, 1)' }}
        />
      </svg>
      <span
        className={`absolute font-mono text-xl font-semibold tracking-tight tabular-nums ${textClass}`}
      >
        {clamped}
      </span>
    </div>
  );
}

export function InspectorPanel({
  locale,
  originalInput,
  scenario,
  source,
  model,
  usage,
  result,
  isLoading,
  activeTab,
  onTabChange,
  onQuoteHover,
  onFixIssue,
  onFixAll,
  fixableCount,
  onApplyToInput,
  onCopyMetaPrompt,
  onNotify,
}: InspectorPanelProps) {
  const t = UI_COPY[locale];
  const [filterType, setFilterType] = useState<'all' | IssueType>('all');
  const [diffTarget, setDiffTarget] = useState<DiffTarget>('concise');
  const [diffGranularity, setDiffGranularity] = useState<DiffGranularity>(
    locale === 'en' ? 'word' : 'char',
  );
  const [diffLayout, setDiffLayout] = useState<DiffLayout>('unified');
  const [copiedKey, setCopiedKey] = useState<'main' | 'md' | null>(null);

  const typeCounts = useMemo(() => {
    const map: Partial<Record<IssueType, number>> = {};
    if (!result) return map;
    for (const issue of result.issues) {
      map[issue.type] = (map[issue.type] ?? 0) + 1;
    }
    return map;
  }, [result]);

  const effectiveFilter =
    filterType !== 'all' && !typeCounts[filterType] ? 'all' : filterType;

  const displayIssues = useMemo(() => {
    if (!result) return [];
    if (effectiveFilter === 'all') return result.issues;
    return result.issues.filter((i) => i.type === effectiveFilter);
  }, [result, effectiveFilter]);

  const conciseMetrics = useMemo(
    () => (result ? computeDiffMetrics(originalInput, result.optimized_concise) : null),
    [originalInput, result],
  );
  const strictMetrics = useMemo(
    () => (result ? computeDiffMetrics(originalInput, result.optimized_strict) : null),
    [originalInput, result],
  );

  const currentRewriteText = useMemo(() => {
    if (!result) return '';
    if (activeTab === 'strict') return result.optimized_strict;
    if (activeTab === 'diff') {
      return diffTarget === 'concise' ? result.optimized_concise : result.optimized_strict;
    }
    return result.optimized_concise;
  }, [activeTab, diffTarget, result]);

  const activeMetrics = useMemo(() => {
    if (!result) return null;
    if (activeTab === 'strict') return strictMetrics;
    if (activeTab === 'diff') {
      return diffTarget === 'concise' ? conciseMetrics : strictMetrics;
    }
    return conciseMetrics;
  }, [activeTab, diffTarget, conciseMetrics, strictMetrics, result]);

  const diffChanges = useMemo(() => {
    if (!result || activeTab !== 'diff') return [];
    const targetText =
      diffTarget === 'concise' ? result.optimized_concise : result.optimized_strict;
    return computeDiff(originalInput, targetText, diffGranularity);
  }, [activeTab, diffGranularity, diffTarget, originalInput, result]);

  if (isLoading) {
    return (
      <section className="studio-sheet flex min-h-[520px] flex-col p-6">
        <div className="flex items-center gap-4 animate-pulse">
          <div className="h-[68px] w-[68px] rounded-full bg-surface-2" />
          <div className="flex-1 space-y-2.5">
            <div className="h-4 w-32 rounded bg-surface-2" />
            <div className="h-3.5 w-3/4 rounded bg-surface-2" />
          </div>
        </div>
        <div className="mt-6 h-10 w-full rounded-xl bg-surface-2 animate-pulse" />
        <div className="mt-5 space-y-3 animate-pulse">
          <div className="h-20 rounded-xl bg-surface-2/70" />
          <div className="h-20 rounded-xl bg-surface-2/70" />
          <div className="h-20 rounded-xl bg-surface-2/70" />
        </div>
      </section>
    );
  }

  if (!result || !source || !activeMetrics) {
    return (
      <section className="studio-sheet flex min-h-[520px] flex-col items-center justify-center px-6 py-20 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand/10 text-brand">
          <Sparkles className="h-5 w-5" />
        </div>
        <h3 className="mt-4 text-sm font-semibold text-ink-primary">
          {t.diagEmptyTitle}
        </h3>
        <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-ink-muted">
          {t.diagEmptyDesc}
        </p>
      </section>
    );
  }

  const clamped = Math.max(0, Math.min(100, result.score));
  const scoreLabel =
    clamped >= 75
      ? t.scoreLabels.good
      : clamped >= 50
        ? t.scoreLabels.mid
        : t.scoreLabels.bad;
  const scorePillTone =
    clamped >= 75
      ? 'bg-accent-sage/12 text-accent-sage'
      : clamped >= 50
        ? 'bg-accent-amber/12 text-accent-amber'
        : 'bg-accent-crimson/12 text-accent-crimson';

  const deltaTone =
    activeMetrics.charDeltaPct < 0
      ? 'text-accent-sage bg-accent-sage/10'
      : activeMetrics.charDeltaPct > 0
        ? 'text-accent-amber bg-accent-amber/10'
        : 'text-ink-secondary bg-surface-2';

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

  const tabs: Array<{ id: OutputTab; label: string; badge?: string; badgeTone?: string }> = [
    {
      id: 'issues',
      label: t.tabIssues,
      badge: String(result.issues.length),
      badgeTone:
        result.issues.length === 0
          ? 'text-accent-sage'
          : 'text-ink-muted',
    },
    {
      id: 'concise',
      label: t.tabConcise,
      badge: conciseMetrics ? formatDeltaPercent(conciseMetrics.charDeltaPct) : undefined,
      badgeTone: conciseMetrics && conciseMetrics.charDeltaPct < 0 ? 'text-accent-sage' : 'text-ink-muted',
    },
    {
      id: 'strict',
      label: t.tabStrict,
      badge: strictMetrics ? formatDeltaPercent(strictMetrics.charDeltaPct) : undefined,
      badgeTone: 'text-ink-muted',
    },
    {
      id: 'diff',
      label: t.tabDiff,
    },
  ];

  return (
    <section className="studio-sheet flex min-h-[520px] flex-col animate-panel-in">
      {/* Hero Score Header */}
      <div className="flex flex-col gap-4 border-b border-line-subtle p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="flex items-center gap-4 min-w-0">
          <ScoreRing score={clamped} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${scorePillTone}`}>
                {scoreLabel}
              </span>
              <span className="rounded-full bg-surface-2 px-2 py-0.5 font-mono text-[10.5px] text-ink-secondary">
                {SOURCE_LABELS[locale][source]}
                {source === 'llm' && model ? ` · ${model}` : ''}
              </span>
              {usage?.latencyMs !== undefined && (
                <span className="font-mono text-[10.5px] text-ink-muted tabular-nums">
                  {usage.latencyMs}ms
                </span>
              )}
              {usage?.totalTokens !== undefined && (
                <span className="font-mono text-[10.5px] text-ink-muted tabular-nums">
                  {usage.totalTokens} tok
                </span>
              )}
            </div>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-ink-secondary">
              {result.summary}
            </p>
          </div>
        </div>

        {fixableCount > 0 && (
          <button
            type="button"
            onClick={onFixAll}
            className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-brand/35 bg-brand/10 px-3.5 text-xs font-semibold text-brand transition hover:bg-brand/18"
          >
            <Wand2 className="h-3.5 w-3.5" />
            {t.fixAllBtn(fixableCount)}
          </button>
        )}
      </div>

      {/* Unified Segmented Tabs */}
      <div className="border-b border-line-subtle px-5 py-3 sm:px-6">
        <div
          className="grid grid-cols-4 gap-1 rounded-xl bg-surface-2 p-1"
          role="tablist"
        >
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onTabChange(tab.id)}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 ${
                  active
                    ? 'bg-surface-1 text-ink-primary shadow-sm'
                    : 'text-ink-muted hover:text-ink-primary'
                }`}
              >
                <span className="truncate">{tab.label}</span>
                {tab.badge && (
                  <span
                    className={`hidden font-mono text-[10px] tabular-nums sm:inline ${
                      tab.badgeTone ?? 'text-ink-muted'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Tab Content */}
      <div className="flex flex-1 flex-col p-5 sm:p-6">
        {activeTab === 'issues' && (
          <div className="flex flex-1 flex-col gap-4 animate-panel-in">
            {/* Subtle filter pills */}
            {result.issues.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setFilterType('all')}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                    effectiveFilter === 'all'
                      ? 'bg-surface-3 text-ink-primary'
                      : 'text-ink-muted hover:bg-surface-2 hover:text-ink-primary'
                  }`}
                >
                  {t.filterAll} {result.issues.length}
                </button>
                {(Object.keys(typeCounts) as IssueType[]).map((type) => {
                  const style = ISSUE_TYPE_STYLE[type];
                  const active = effectiveFilter === type;
                  return (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setFilterType(active ? 'all' : type)}
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                        active
                          ? 'bg-surface-3 text-ink-primary'
                          : 'text-ink-muted hover:bg-surface-2 hover:text-ink-primary'
                      }`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${style.dotClass}`} />
                      <span>{ISSUE_LABELS[locale][type].label}</span>
                      <span className="font-mono text-[10px] opacity-70 tabular-nums">
                        {typeCounts[type]}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {displayIssues.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center rounded-xl bg-accent-sage/[0.06] py-12 text-center">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-accent-sage/15 text-accent-sage">
                  <Check className="h-5 w-5" />
                </div>
                <p className="mt-3 text-sm font-medium text-ink-primary">
                  {t.issuesClean}
                </p>
                <button
                  type="button"
                  onClick={() => onTabChange('diff')}
                  className="mt-4 inline-flex items-center gap-1 rounded-full bg-surface-1 px-3.5 py-1.5 text-xs font-medium text-ink-primary shadow-sm transition hover:bg-surface-2"
                >
                  {t.viewRewrite}
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {displayIssues.map((issue, idx) => {
                  const style = ISSUE_TYPE_STYLE[issue.type];
                  const fixable = canFixIssue(issue);
                  const fixLabel =
                    getFixLabel(issue.ruleId, issue.type, locale) ??
                    (issue.type === 'missing_format'
                      ? locale === 'en'
                        ? 'Add format'
                        : '补全格式'
                      : issue.type === 'missing_constraint'
                        ? locale === 'en'
                          ? 'Add guardrails'
                          : '补全约束'
                        : t.fixWord);

                  return (
                    <article
                      key={`${issue.type}-${idx}`}
                      onMouseEnter={() => onQuoteHover(issue.quote)}
                      onMouseLeave={() => onQuoteHover(null)}
                      className="flex items-start justify-between gap-3 rounded-xl border border-line-subtle bg-surface-2/45 p-3.5 transition hover:border-line-strong hover:bg-surface-2/75"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10.5px] font-semibold ${style.badgeClass}`}
                          >
                            <span className={`h-1.5 w-1.5 rounded-full ${style.dotClass}`} />
                            {ISSUE_LABELS[locale][issue.type].label}
                          </span>
                          {issue.quote ? (
                            <code className="max-w-full truncate rounded-md bg-surface-3/80 px-1.5 py-0.5 font-mono text-[11px] text-ink-primary">
                              “{issue.quote}”
                            </code>
                          ) : (
                            <span className="font-mono text-[10.5px] text-ink-muted">
                              {t.globalMissing}
                            </span>
                          )}
                        </div>
                        <p className="text-[13px] font-medium leading-relaxed text-ink-primary">
                          {issue.reason}
                        </p>
                        <p className="text-xs leading-relaxed text-ink-muted">
                          {issue.suggestion}
                        </p>
                      </div>

                      {fixable && (
                        <button
                          type="button"
                          onClick={() => onFixIssue(issue)}
                          className="mt-0.5 inline-flex shrink-0 items-center gap-1 rounded-lg border border-line-strong bg-surface-1 px-2.5 py-1.5 text-[11px] font-medium text-ink-primary shadow-sm transition hover:border-brand/40 hover:text-brand"
                        >
                          <Wand2 className="h-3 w-3" />
                          {fixLabel}
                        </button>
                      )}
                    </article>
                  );
                })}
              </div>
            )}

            {displayIssues.length > 0 && (
              <div className="mt-auto flex justify-end pt-2">
                <button
                  type="button"
                  onClick={() => onTabChange('concise')}
                  className="inline-flex items-center gap-1 text-xs font-medium text-brand transition hover:opacity-80"
                >
                  {t.viewRewrite}
                </button>
              </div>
            )}
          </div>
        )}

        {(activeTab === 'concise' || activeTab === 'strict' || activeTab === 'diff') && (
          <div className="flex flex-1 flex-col gap-4 animate-panel-in">
            {/* Compression metrics + Action toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-ink-secondary tabular-nums">
                <span>
                  {activeMetrics.originalChars} {t.chars}
                </span>
                <ArrowRight className="h-3.5 w-3.5 opacity-45" />
                <span className="font-semibold text-ink-primary">
                  {activeMetrics.optimizedChars} {t.chars}
                </span>
                <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${deltaTone}`}>
                  {formatDeltaPercent(activeMetrics.charDeltaPct)}
                </span>
                <span className="hidden text-[11px] text-ink-muted sm:inline">
                  ~{activeMetrics.originalTokens}→{activeMetrics.optimizedTokens} {t.estTokens}
                </span>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={onCopyMetaPrompt}
                  title={t.copyWebAiTitle}
                  className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs text-ink-secondary transition hover:bg-surface-2 hover:text-ink-primary"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{t.sendWebAi}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onApplyToInput(currentRewriteText)}
                  title={t.applyBackTitle}
                  className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs text-ink-secondary transition hover:bg-surface-2 hover:text-ink-primary"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{t.applyBack}</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopyMarkdown}
                  title={t.copyMdTitle}
                  className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs text-ink-secondary transition hover:bg-surface-2 hover:text-ink-primary"
                >
                  {copiedKey === 'md' ? (
                    <Check className="h-3.5 w-3.5 text-accent-sage" />
                  ) : (
                    <FileText className="h-3.5 w-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleExportMarkdown}
                  title={t.exportMdTitle}
                  className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs text-ink-secondary transition hover:bg-surface-2 hover:text-ink-primary"
                >
                  <Download className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void handleCopy(
                      currentRewriteText,
                      'main',
                      activeTab === 'strict' || (activeTab === 'diff' && diffTarget === 'strict')
                        ? t.tabStrict
                        : t.tabConcise,
                    )
                  }
                  className="ml-1 inline-flex h-8 items-center gap-1.5 rounded-lg bg-ink-primary px-3 text-xs font-medium text-surface-1 transition hover:opacity-90"
                >
                  {copiedKey === 'main' ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copiedKey === 'main' ? t.copied : t.copy}
                </button>
              </div>
            </div>

            {activeMetrics.missingPlaceholders.length > 0 && (
              <div className="flex items-start gap-2 rounded-xl border border-accent-amber/30 bg-accent-amber/10 px-3.5 py-2.5 text-xs text-accent-amber">
                <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <div>
                  {t.placeholderWarn}{' '}
                  <code className="font-mono font-semibold">
                    {activeMetrics.missingPlaceholders.join(', ')}
                  </code>
                </div>
              </div>
            )}

            {activeTab === 'diff' ? (
              <div className="flex flex-1 flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex rounded-lg bg-surface-2 p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setDiffTarget('concise')}
                      className={`rounded-md px-2.5 py-1 font-medium transition ${
                        diffTarget === 'concise'
                          ? 'bg-surface-1 text-ink-primary shadow-sm'
                          : 'text-ink-muted hover:text-ink-primary'
                      }`}
                    >
                      {t.diffConcise} ({formatDeltaPercent(conciseMetrics?.charDeltaPct ?? 0)})
                    </button>
                    <button
                      type="button"
                      onClick={() => setDiffTarget('strict')}
                      className={`rounded-md px-2.5 py-1 font-medium transition ${
                        diffTarget === 'strict'
                          ? 'bg-surface-1 text-ink-primary shadow-sm'
                          : 'text-ink-muted hover:text-ink-primary'
                      }`}
                    >
                      {t.diffStrict} ({formatDeltaPercent(strictMetrics?.charDeltaPct ?? 0)})
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="inline-flex rounded-lg bg-surface-2 p-0.5 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setDiffGranularity('word')}
                        className={`rounded-md px-2 py-1 font-medium transition ${
                          diffGranularity === 'word'
                            ? 'bg-surface-1 text-ink-primary shadow-sm'
                            : 'text-ink-muted'
                        }`}
                      >
                        {t.granWord}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDiffGranularity('char')}
                        className={`rounded-md px-2 py-1 font-medium transition ${
                          diffGranularity === 'char'
                            ? 'bg-surface-1 text-ink-primary shadow-sm'
                            : 'text-ink-muted'
                        }`}
                      >
                        {t.granChar}
                      </button>
                    </div>

                    <div className="inline-flex rounded-lg bg-surface-2 p-0.5">
                      <button
                        type="button"
                        onClick={() => setDiffLayout('unified')}
                        title={t.layoutUnified}
                        className={`rounded-md p-1.5 transition ${
                          diffLayout === 'unified'
                            ? 'bg-surface-1 text-ink-primary shadow-sm'
                            : 'text-ink-muted'
                        }`}
                      >
                        <Rows3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDiffLayout('split')}
                        title={t.layoutSplit}
                        className={`rounded-md p-1.5 transition ${
                          diffLayout === 'split'
                            ? 'bg-surface-1 text-ink-primary shadow-sm'
                            : 'text-ink-muted'
                        }`}
                      >
                        <Columns2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                {diffLayout === 'unified' ? (
                  <div className="flex-1 rounded-xl border border-line-subtle bg-surface-2/50 p-4 font-mono text-[13px] leading-[1.9] text-ink-primary whitespace-pre-wrap break-words">
                    {diffChanges.map((part, idx) =>
                      part.added ? (
                        <span key={idx} className="diff-add">
                          {part.value}
                        </span>
                      ) : part.removed ? (
                        <span key={idx} className="diff-remove">
                          {part.value}
                        </span>
                      ) : (
                        <span key={idx}>{part.value}</span>
                      ),
                    )}
                  </div>
                ) : (
                  <div className="grid flex-1 gap-3 md:grid-cols-2">
                    <div className="rounded-xl border border-line-subtle bg-surface-2/50 p-4">
                      <div className="mb-2 flex items-center justify-between font-mono text-[10px] font-semibold tracking-wider text-ink-muted">
                        <span>{t.originalPromptCap}</span>
                        <span>{activeMetrics.originalChars}</span>
                      </div>
                      <div className="font-mono text-[12.5px] leading-[1.85] text-ink-primary whitespace-pre-wrap break-words">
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

                    <div className="rounded-xl border border-line-subtle bg-surface-2/50 p-4">
                      <div className="mb-2 flex items-center justify-between font-mono text-[10px] font-semibold tracking-wider text-ink-muted">
                        <span>
                          {diffTarget === 'concise' ? t.conciseCap : t.strictCap}
                        </span>
                        <span>{activeMetrics.optimizedChars}</span>
                      </div>
                      <div className="font-mono text-[12.5px] leading-[1.85] text-ink-primary whitespace-pre-wrap break-words">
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
              <div className="flex flex-1 flex-col gap-3">
                <p className="text-xs text-ink-muted">
                  {activeTab === 'concise' ? t.conciseHint : t.strictHint}
                </p>
                <pre className="flex-1 overflow-x-auto rounded-xl border border-line-subtle bg-surface-2/50 p-4 font-mono text-[13.5px] leading-[1.85] text-ink-primary whitespace-pre-wrap break-words">
                  {currentRewriteText}
                </pre>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
