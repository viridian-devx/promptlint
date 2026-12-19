import { useMemo, useState } from 'react';
import { Check, Wand2 } from 'lucide-react';
import { canFixIssue, getFixLabel } from '../core/fixer';
import { ISSUE_LABELS, SOURCE_LABELS, UI_COPY } from '../core/i18n';
import {
  ISSUE_TYPE_STYLE,
  type AnalysisSource,
  type AnalysisUsage,
  type DiagnosisResult,
  type IssueType,
  type Locale,
  type PromptIssue,
} from '../core/types';

interface DiagnosisPanelProps {
  locale: Locale;
  result: DiagnosisResult | null;
  source: AnalysisSource | null;
  model?: string;
  usage?: AnalysisUsage;
  isLoading: boolean;
  onQuoteHover: (quote: string | null) => void;
  onFixIssue: (issue: PromptIssue) => void;
  onFixAll: () => void;
  fixableCount: number;
}

export function DiagnosisPanel({
  locale,
  result,
  source,
  model,
  usage,
  isLoading,
  onQuoteHover,
  onFixIssue,
  onFixAll,
  fixableCount,
}: DiagnosisPanelProps) {
  const t = UI_COPY[locale];
  const [filterType, setFilterType] = useState<'all' | IssueType>('all');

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

  if (isLoading) {
    return (
      <section className="border-b border-line-subtle px-5 py-6">
        <div className="space-y-3 animate-pulse">
          <div className="flex items-baseline gap-3">
            <div className="h-9 w-16 rounded bg-surface-2" />
            <div className="h-4 w-48 rounded bg-surface-2" />
          </div>
          <div className="h-1.5 w-full rounded bg-surface-2" />
          <div className="h-12 w-full rounded bg-surface-2/60" />
          <div className="h-12 w-full rounded bg-surface-2/60" />
        </div>
      </section>
    );
  }

  if (!result || !source) {
    return (
      <section className="flex flex-col items-center justify-center border-b border-line-subtle px-6 py-16 text-center">
        <p className="text-sm font-medium text-ink-primary">{t.diagEmptyTitle}</p>
        <p className="mt-1 max-w-sm text-xs leading-relaxed text-ink-muted">
          {t.diagEmptyDesc}
        </p>
      </section>
    );
  }

  const clamped = Math.max(0, Math.min(100, result.score));
  const barColor =
    clamped >= 75
      ? 'bg-accent-sage'
      : clamped >= 50
        ? 'bg-accent-amber'
        : 'bg-accent-crimson';
  const scoreTextColor =
    clamped >= 75
      ? 'text-accent-sage'
      : clamped >= 50
        ? 'text-accent-amber'
        : 'text-accent-crimson';
  const scoreState =
    clamped >= 75
      ? t.scoreLabels.good
      : clamped >= 50
        ? t.scoreLabels.mid
        : t.scoreLabels.bad;

  return (
    <section className="animate-panel-in border-b border-line-subtle">
      {/* Top Score & Verdict Header */}
      <div className="px-4 py-5 sm:px-6">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <div className="flex items-baseline gap-3">
            <span
              className={`font-mono text-4xl font-semibold tracking-tight tabular-nums ${scoreTextColor}`}
            >
              {clamped}
            </span>
            <span className="font-mono text-xs text-ink-muted">/ 100</span>
            <span className={`text-xs font-medium ${scoreTextColor}`}>
              {scoreState}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-ink-muted">
            <span className="rounded border border-line-subtle bg-surface-2/60 px-1.5 py-0.5 text-ink-secondary">
              {SOURCE_LABELS[locale][source]}
              {source === 'llm' && model ? ` · ${model}` : ''}
            </span>
            {usage?.latencyMs !== undefined && (
              <span className="tabular-nums">{usage.latencyMs}ms</span>
            )}
            {usage?.totalTokens !== undefined && (
              <span className="tabular-nums">{usage.totalTokens} tok</span>
            )}
          </div>
        </div>

        {/* Hairline score meter */}
        <div className="mt-3 h-1 w-full overflow-hidden rounded-full bg-surface-2">
          <div
            className={`h-full rounded-full ${barColor}`}
            style={{
              width: `${clamped}%`,
              transition: 'width 420ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          />
        </div>

        <p className="mt-3 text-[13px] leading-relaxed text-ink-secondary">
          {result.summary}
        </p>

        {/* Minimal filter row + Fix All */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={() => setFilterType('all')}
              className={`rounded-md px-2 py-1 text-[11px] transition ${
                effectiveFilter === 'all'
                  ? 'bg-surface-2 font-medium text-ink-primary'
                  : 'text-ink-muted hover:text-ink-primary'
              }`}
            >
              {t.filterAll}{' '}
              <span className="font-mono opacity-70 tabular-nums">
                {result.issues.length}
              </span>
            </button>

            {(Object.keys(typeCounts) as IssueType[]).map((type) => {
              const style = ISSUE_TYPE_STYLE[type];
              const active = effectiveFilter === type;
              return (
                <button
                  key={type}
                  type="button"
                  onClick={() => setFilterType(active ? 'all' : type)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] transition ${
                    active
                      ? 'bg-surface-2 font-medium text-ink-primary'
                      : 'text-ink-muted hover:text-ink-primary'
                  }`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${style.dotClass}`} />
                  <span>{ISSUE_LABELS[locale][type].label}</span>
                  <span className="font-mono opacity-70 tabular-nums">
                    {typeCounts[type]}
                  </span>
                </button>
              );
            })}
          </div>

          {fixableCount > 0 && (
            <button
              type="button"
              onClick={onFixAll}
              className="inline-flex shrink-0 items-center gap-1 rounded-md border border-line-strong bg-surface-1 px-2.5 py-1 text-[11px] font-medium text-ink-primary transition hover:bg-surface-2"
            >
              <Wand2 className="h-3 w-3 text-accent-sage" />
              {t.fixAllBtn(fixableCount)}
            </button>
          )}
        </div>
      </div>

      {/* Unified hairline-divided compiler diagnostics list */}
      <div className="border-t border-line-subtle">
        {displayIssues.length === 0 ? (
          <div className="flex items-center gap-2 px-4 py-4 text-xs text-accent-sage sm:px-6">
            <Check className="h-3.5 w-3.5 shrink-0" />
            {t.issuesClean}
          </div>
        ) : (
          <div className="divide-y divide-line-subtle">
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
                  className="flex items-start justify-between gap-4 px-4 py-3.5 transition hover:bg-surface-2/35 sm:px-6"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${style.textClass}`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${style.dotClass}`} />
                        {ISSUE_LABELS[locale][issue.type].label}
                      </span>
                      {issue.quote ? (
                        <code className="max-w-full truncate rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[11px] text-ink-primary">
                          “{issue.quote}”
                        </code>
                      ) : (
                        <span className="font-mono text-[10px] text-ink-muted">
                          [{t.globalMissing}]
                        </span>
                      )}
                    </div>
                    <p className="text-[12.5px] leading-relaxed text-ink-primary">
                      {issue.reason}
                    </p>
                    <p className="text-xs leading-relaxed text-ink-muted">
                      <span className="mr-1.5 font-mono text-[10px] uppercase tracking-wider text-ink-secondary">
                        →
                      </span>
                      {issue.suggestion}
                    </p>
                  </div>

                  {fixable && (
                    <button
                      type="button"
                      onClick={() => onFixIssue(issue)}
                      className="mt-0.5 inline-flex shrink-0 items-center gap-1 rounded-md border border-line-subtle bg-surface-1 px-2 py-1 text-[11px] font-medium text-ink-secondary transition hover:border-line-strong hover:text-ink-primary"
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
      </div>
    </section>
  );
}
