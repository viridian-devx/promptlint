import { useMemo, useRef } from 'react';
import {
  Eraser,
  Loader2,
  ShieldCheck,
  Sparkles,
  Square,
  TriangleAlert,
} from 'lucide-react';
import { EXAMPLE_PROMPTS } from '../core/examples';
import { computeLocalScore, runLocalLint } from '../core/rules';
import { countChars, countLines, estimateTokens } from '../core/tokens';
import {
  ISSUE_TYPE_META,
  SCENARIO_META,
  type ExamplePrompt,
  type LocalHint,
  type Scenario,
} from '../core/types';

interface InputPanelProps {
  value: string;
  onChange: (next: string) => void;
  scenario: Scenario;
  onScenarioChange: (scenario: Scenario) => void;
  activeExampleId: string | null;
  onSelectExample: (example: ExamplePrompt) => void;
  isLoading: boolean;
  onDiagnoseLLM: () => void;
  onDiagnoseLocal: () => void;
  onCancel: () => void;
  onClear: () => void;
  hasApiReady: boolean;
  highlightedQuote: string | null;
}

const SCENARIOS: Scenario[] = ['general', 'coding', 'analysis', 'writing'];

export function InputPanel({
  value,
  onChange,
  scenario,
  onScenarioChange,
  activeExampleId,
  onSelectExample,
  isLoading,
  onDiagnoseLLM,
  onDiagnoseLocal,
  onCancel,
  onClear,
  hasApiReady,
  highlightedQuote,
}: InputPanelProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const hints = useMemo(() => runLocalLint(value, scenario), [value, scenario]);
  const liveScore = useMemo(() => computeLocalScore(value, hints), [value, hints]);
  const chars = countChars(value);
  const tokens = estimateTokens(value);
  const lines = countLines(value);

  const scoreTone =
    !value.trim()
      ? 'text-ink-muted'
      : liveScore >= 75
        ? 'text-emerald-600 dark:text-emerald-400'
        : liveScore >= 50
          ? 'text-amber-600 dark:text-amber-400'
          : 'text-rose-600 dark:text-rose-400';

  const handleSelectHint = (hint: LocalHint) => {
    const el = textareaRef.current;
    if (!el || typeof hint.start !== 'number' || typeof hint.end !== 'number') return;
    el.focus();
    el.setSelectionRange(hint.start, hint.end);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      if (!value.trim() || isLoading) return;
      if (hasApiReady) {
        onDiagnoseLLM();
      } else {
        onDiagnoseLocal();
      }
    }
  };

  return (
    <section className="flex flex-col gap-3 rounded-xl border border-line-subtle bg-surface-1 p-4 shadow-sm">
      {/* Compact example row for viewports below xl */}
      <div className="flex flex-wrap items-center gap-1.5 xl:hidden">
        <span className="mr-0.5 text-[11px] font-medium text-ink-muted">样例:</span>
        {EXAMPLE_PROMPTS.map((ex) => {
          const isActive = activeExampleId === ex.id;
          return (
            <button
              key={ex.id}
              type="button"
              onClick={() => onSelectExample(ex)}
              className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-medium transition ${
                isActive
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                  : 'border-line-subtle bg-surface-2 text-ink-secondary hover:text-ink-primary'
              }`}
            >
              <span>{ex.title}</span>
            </button>
          );
        })}
      </div>

      {/* Header row: Label + Clear */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold text-ink-primary">原始 Prompt</h2>
          {value.trim() && (
            <span className={`font-mono text-[11px] font-medium ${scoreTone}`}>
              预检 {liveScore}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onClear}
          disabled={!value}
          className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-ink-muted transition hover:bg-surface-2 hover:text-ink-primary disabled:pointer-events-none disabled:opacity-40"
        >
          <Eraser className="h-3 w-3" />
          清空
        </button>
      </div>

      {/* Scenario radio selector */}
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4" role="radiogroup" aria-label="目标场景">
        {SCENARIOS.map((key) => {
          const meta = SCENARIO_META[key];
          const active = scenario === key;
          return (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={active}
              title={meta.description}
              onClick={() => onScenarioChange(key)}
              className={`flex flex-col items-start rounded-lg border px-2.5 py-1.5 text-left transition ${
                active
                  ? 'border-emerald-500/45 bg-emerald-500/10 text-ink-primary'
                  : 'border-line-subtle bg-surface-2/50 text-ink-secondary hover:border-line-strong hover:text-ink-primary'
              }`}
            >
              <span className="text-xs font-medium">{meta.label}</span>
              <span className="hidden truncate text-[10px] text-ink-muted sm:block">
                {meta.description.split('、')[0]}
              </span>
            </button>
          );
        })}
      </div>

      {/* Prompt textarea */}
      <div className="relative">
        <textarea
          ref={textareaRef}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          rows={11}
          spellCheck={false}
          placeholder={`粘贴待诊断的原始 Prompt…\n\n支持保留 {{variable}} / [占位符]；实时运行本地规则预检。\n提示：点击顶部「演示样例」无需 API Key 即可体验。`}
          className="w-full resize-y rounded-lg border border-line-subtle bg-surface-2/60 p-3.5 font-mono text-[13px] leading-relaxed text-ink-primary placeholder:text-ink-muted/75 focus:border-emerald-500/50 focus:outline-none focus:ring-2 focus:ring-emerald-500/15"
        />

        {/* Inline stats footer */}
        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 px-0.5 font-mono text-[11px] text-ink-muted">
          <div className="flex items-center gap-3">
            <span>{chars} 字符</span>
            <span>≈ {tokens} Token</span>
            <span>{lines} 行</span>
          </div>
          <span className="hidden sm:inline">Ctrl/⌘ + Enter 快速运行</span>
        </div>
      </div>

      {/* Highlighted quote indicator when user hovers/clicks an issue card */}
      {highlightedQuote && value.includes(highlightedQuote) && (
        <div className="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-xs text-amber-700 dark:text-amber-300">
          <TriangleAlert className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate font-mono">定位片段：{highlightedQuote}</span>
        </div>
      )}

      {/* Real-time local lint rule chips */}
      <div className="rounded-lg border border-line-subtle bg-surface-2/40 p-2.5">
        <div className="mb-1.5 flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-[11px] font-medium text-ink-secondary">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
            本地实时预检
          </span>
          <span className="font-mono text-[10px] text-ink-muted">
            {!value.trim()
              ? '等待输入'
              : hints.length === 0
                ? '0 警告'
                : `${hints.length} 项提示`}
          </span>
        </div>

        {!value.trim() ? (
          <p className="text-xs text-ink-muted">
            输入时自动毫秒级检测模糊词、冗余人设、逻辑冲突与缺失约束。
          </p>
        ) : hints.length === 0 ? (
          <p className="text-xs text-emerald-600 dark:text-emerald-400">
            未命中本地常见反模式词条，可继续用 AI 深度诊断语义密度。
          </p>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {hints.map((hint) => {
              const meta = ISSUE_TYPE_META[hint.type];
              const isClickable = typeof hint.start === 'number';
              return (
                <button
                  key={hint.id}
                  type="button"
                  onClick={() => handleSelectHint(hint)}
                  title={`${meta.label}：${hint.reason}\n建议：${hint.suggestion}`}
                  className={`inline-flex max-w-full items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] transition ${
                    meta.hintClass
                  } ${isClickable ? 'cursor-pointer' : 'cursor-default'}`}
                >
                  <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${meta.dotClass}`} />
                  <span className="truncate font-mono">{hint.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Primary Action Bar */}
      <div className="flex flex-col gap-2 pt-0.5 sm:flex-row">
        {isLoading ? (
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-lg border border-rose-500/40 bg-rose-500/15 px-4 text-sm font-medium text-rose-700 transition hover:bg-rose-500/25 dark:text-rose-300"
          >
            <Loader2 className="h-4 w-4 animate-spin" />
            正在调用模型…
            <Square className="ml-1 h-3 w-3 fill-current" />
            取消
          </button>
        ) : (
          <button
            type="button"
            onClick={onDiagnoseLLM}
            disabled={!value.trim()}
            className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 text-sm font-medium text-white shadow-sm transition hover:bg-emerald-500 disabled:pointer-events-none disabled:opacity-45"
          >
            <Sparkles className="h-4 w-4" />
            诊断并重构
            {!hasApiReady && (
              <span className="rounded bg-white/15 px-1.5 py-0.5 font-mono text-[10px]">
                需配 Key
              </span>
            )}
          </button>
        )}

        <button
          type="button"
          onClick={onDiagnoseLocal}
          disabled={!value.trim() || isLoading}
          title="不调用任何 API，使用纯本地规则生成初步诊断与约束版"
          className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-line-strong bg-surface-2 px-3.5 text-sm font-medium text-ink-primary transition hover:bg-surface-3 disabled:pointer-events-none disabled:opacity-45"
        >
          <ShieldCheck className="h-4 w-4 text-emerald-500" />
          本地快检
        </button>
      </div>
    </section>
  );
}
