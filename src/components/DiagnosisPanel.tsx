import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Cpu,
  FlaskConical,
  ShieldCheck,
  Sparkles,
  Wand2,
  Zap,
} from 'lucide-react';
import { canFixIssue, getFixLabel } from '../core/fixer';
import {
  ISSUE_TYPE_META,
  type AnalysisSource,
  type AnalysisUsage,
  type DiagnosisResult,
  type IssueType,
  type PromptIssue,
} from '../core/types';

interface DiagnosisPanelProps {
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

const SOURCE_BADGE: Record<
  AnalysisSource,
  { label: string; icon: typeof Sparkles; className: string }
> = {
  example: {
    label: '演示预设',
    icon: FlaskConical,
    className:
      'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300',
  },
  local: {
    label: '本地静态规则',
    icon: ShieldCheck,
    className:
      'border-zinc-500/30 bg-zinc-500/10 text-zinc-700 dark:text-zinc-300',
  },
  llm: {
    label: 'AI 模型诊断',
    icon: Cpu,
    className:
      'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  },
};

function ScoreRing({ score }: { score: number }) {
  const radius = 26;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, score));
  const dashOffset = circumference * (1 - clamped / 100);

  const color =
    clamped >= 75
      ? { stroke: '#10b981', text: 'text-emerald-600 dark:text-emerald-400', label: '清晰' }
      : clamped >= 50
        ? { stroke: '#f59e0b', text: 'text-amber-600 dark:text-amber-400', label: '待收紧' }
        : { stroke: '#f43f5e', text: 'text-rose-600 dark:text-rose-400', label: '高噪' };

  return (
    <div className="relative flex h-16 w-16 shrink-0 items-center justify-center">
      <svg className="h-16 w-16 -rotate-90" viewBox="0 0 64 64" aria-hidden="true">
        <circle
          cx="32"
          cy="32"
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth="4.5"
          className="text-surface-3"
        />
        <circle
          cx="32"
          cy="32"
          r={radius}
          fill="none"
          stroke={color.stroke}
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          style={{ transition: 'stroke-dashoffset 450ms cubic-bezier(0.22, 1, 0.36, 1)' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
        <span className={`font-mono text-lg font-bold tabular-nums ${color.text}`}>
          {clamped}
        </span>
        <span className="mt-0.5 text-[9px] font-medium text-ink-muted">{color.label}</span>
      </div>
    </div>
  );
}

export function DiagnosisPanel({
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
  const [filterType, setFilterType] = useState<'all' | IssueType>('all');

  const typeCounts = useMemo(() => {
    const map: Partial<Record<IssueType, number>> = {};
    if (!result) return map;
    for (const issue of result.issues) {
      map[issue.type] = (map[issue.type] ?? 0) + 1;
    }
    return map;
  }, [result]);

  const filteredIssues = useMemo(() => {
    if (!result) return [];
    if (filterType === 'all') return result.issues;
    return result.issues.filter((i) => i.type === filterType);
  }, [result, filterType]);

  // Reset filter gracefully if selected type has no items in new result
  const effectiveFilter =
    filterType !== 'all' && !typeCounts[filterType] ? 'all' : filterType;
  const displayIssues = effectiveFilter === 'all' ? (result?.issues ?? []) : filteredIssues;

  if (isLoading) {
    return (
      <section className="rounded-xl border border-line-subtle bg-surface-1 p-5 shadow-sm">
        <div className="flex items-center gap-4 animate-pulse">
          <div className="h-16 w-16 rounded-full bg-surface-3" />
          <div className="flex-1 space-y-2.5">
            <div className="h-4 w-40 rounded bg-surface-3" />
            <div className="h-3.5 w-4/5 rounded bg-surface-2" />
          </div>
        </div>
        <div className="mt-4 space-y-2.5 animate-pulse">
          <div className="h-16 rounded-lg bg-surface-2" />
          <div className="h-16 rounded-lg bg-surface-2" />
        </div>
      </section>
    );
  }

  if (!result || !source) {
    return (
      <section className="flex flex-col items-center justify-center rounded-xl border border-dashed border-line-strong bg-surface-1/60 px-6 py-10 text-center">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-line-subtle bg-surface-2 text-emerald-500">
          <Sparkles className="h-5 w-5" />
        </div>
        <h3 className="mt-3 text-sm font-semibold text-ink-primary">
          准备就绪，等待诊断
        </h3>
        <p className="mt-1 max-w-sm text-xs leading-relaxed text-ink-muted">
          点击顶部「演示样例」查看预设对比，或粘贴自己的 Prompt 后运行「诊断并重构」/「本地快检」。
        </p>
      </section>
    );
  }

  const badge = SOURCE_BADGE[source];
  const BadgeIcon = badge.icon;

  return (
    <section className="animate-panel-in rounded-xl border border-line-subtle bg-surface-1 p-4 shadow-sm">
      {/* Header Summary */}
      <div className="flex items-start gap-4">
        <ScoreRing score={result.score} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-semibold text-ink-primary">诊断报告</h2>
            <span
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium ${badge.className}`}
            >
              <BadgeIcon className="h-3 w-3" />
              {badge.label}
              {source === 'llm' && model ? ` · ${model}` : ''}
            </span>
            {usage?.latencyMs !== undefined && (
              <span className="inline-flex items-center gap-1 font-mono text-[10px] text-ink-muted">
                <Clock className="h-3 w-3" />
                {(usage.latencyMs / 1000).toFixed(2)}s
              </span>
            )}
            {usage?.totalTokens !== undefined && (
              <span className="inline-flex items-center gap-1 font-mono text-[10px] text-ink-muted">
                <Zap className="h-3 w-3" />
                {usage.totalTokens} tok
              </span>
            )}
          </div>
          <p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">
            {result.summary}
          </p>
        </div>
      </div>

      {/* Filter pills + Fix All */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line-subtle pt-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setFilterType('all')}
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium transition ${
              effectiveFilter === 'all'
                ? 'border-line-strong bg-surface-3 text-ink-primary'
                : 'border-transparent bg-surface-2/60 text-ink-muted hover:text-ink-primary'
            }`}
          >
            全部
            <span className="font-mono text-[10px] opacity-75">{result.issues.length}</span>
          </button>

          {(Object.keys(typeCounts) as IssueType[]).map((type) => {
            const meta = ISSUE_TYPE_META[type];
            const active = effectiveFilter === type;
            return (
              <button
                key={type}
                type="button"
                onClick={() => setFilterType(active ? 'all' : type)}
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium transition ${
                  active
                    ? meta.badgeClass
                    : 'border-transparent bg-surface-2/60 text-ink-muted hover:text-ink-primary'
                }`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
                {meta.label}
                <span className="font-mono text-[10px] opacity-75">{typeCounts[type]}</span>
              </button>
            );
          })}
        </div>

        {fixableCount > 0 && (
          <button
            type="button"
            onClick={onFixAll}
            className="inline-flex shrink-0 items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-700 transition hover:bg-emerald-500/20 dark:text-emerald-300"
          >
            <Wand2 className="h-3 w-3" />
            一键修复全部 ({fixableCount})
          </button>
        )}
      </div>

      {/* Issue cards */}
      <div className="mt-3 space-y-2">
        {displayIssues.length === 0 ? (
          <div className="flex items-center gap-2 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-3 py-2.5 text-xs text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            未检测到明显缺陷，表达密度与边界约束良好。
          </div>
        ) : (
          displayIssues.map((issue, idx) => {
            const meta = ISSUE_TYPE_META[issue.type];
            const fixable = canFixIssue(issue);
            const fixLabel =
              getFixLabel(issue.ruleId, issue.type) ??
              (issue.type === 'missing_format'
                ? '补全格式'
                : issue.type === 'missing_constraint'
                  ? '补全约束'
                  : '应用修复');

            return (
              <article
                key={`${issue.type}-${idx}`}
                onMouseEnter={() => onQuoteHover(issue.quote)}
                onMouseLeave={() => onQuoteHover(null)}
                className={`rounded-lg border border-line-subtle border-l-[3px] bg-surface-2/50 p-3 transition hover:border-line-strong hover:bg-surface-2 ${meta.borderClass}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-semibold ${meta.badgeClass}`}
                    >
                      {meta.label}
                    </span>
                    {issue.quote ? (
                      <code className="max-w-full truncate rounded bg-surface-3 px-1.5 py-0.5 font-mono text-[11px] text-ink-primary">
                        “{issue.quote}”
                      </code>
                    ) : (
                      <span className="font-mono text-[10px] text-ink-muted">
                        [全局缺失]
                      </span>
                    )}
                  </div>

                  {fixable && (
                    <button
                      type="button"
                      onClick={() => onFixIssue(issue)}
                      className="inline-flex shrink-0 items-center gap-1 rounded border border-line-strong bg-surface-1 px-2 py-0.5 text-[10px] font-medium text-ink-primary transition hover:border-emerald-500/45 hover:bg-emerald-500/10 hover:text-emerald-700 dark:hover:text-emerald-300"
                    >
                      <Wand2 className="h-2.5 w-2.5" />
                      {fixLabel}
                    </button>
                  )}
                </div>
                <p className="mt-1.5 text-xs font-medium text-ink-primary leading-relaxed">
                  {issue.reason}
                </p>
                <p className="mt-1 text-xs text-ink-secondary leading-relaxed">
                  <span className="mr-1 font-mono text-[10px] uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                    FIX
                  </span>
                  {issue.suggestion}
                </p>
              </article>
            );
          })
        )}
      </div>
    </section>
  );
}
