import { useMemo, useRef } from 'react';
import {
  Check,
  Copy,
  Eraser,
  KeyRound,
  Loader2,
  Plus,
  Square,
  Wand2,
} from 'lucide-react';
import { EXAMPLE_PROMPTS } from '../core/examples';
import {
  CONSTRAINT_CHIPS,
  getFixLabel,
  type ConstraintChip,
} from '../core/fixer';
import { SCENARIO_LABELS, UI_COPY } from '../core/i18n';
import { computeLocalScore, runLocalLint } from '../core/rules';
import { countChars, countLines, estimateTokens } from '../core/tokens';
import {
  ISSUE_TYPE_STYLE,
  type EngineMode,
  type ExamplePrompt,
  type Locale,
  type LocalHint,
  type Scenario,
} from '../core/types';

interface InputPanelProps {
  locale: Locale;
  value: string;
  onChange: (next: string) => void;
  scenario: Scenario;
  onScenarioChange: (scenario: Scenario) => void;
  engineMode: EngineMode;
  onEngineModeChange: (mode: EngineMode) => void;
  activeExampleId: string | null;
  onSelectExample: (example: ExamplePrompt) => void;
  isLoading: boolean;
  onRunPrimary: () => void;
  onApplyAllFixes: () => void;
  onApplySingleHintFix: (hint: LocalHint) => void;
  onToggleConstraintChip: (chip: ConstraintChip) => void;
  onCopyMetaPrompt: () => void;
  onCancel: () => void;
  onClear: () => void;
  onOpenSettings: () => void;
  hasApiReady: boolean;
  activeModel: string;
  highlightedQuote: string | null;
}

const SCENARIOS: Scenario[] = ['general', 'coding', 'analysis', 'writing'];

export function InputPanel({
  locale,
  value,
  onChange,
  scenario,
  onScenarioChange,
  engineMode,
  onEngineModeChange,
  activeExampleId,
  onSelectExample,
  isLoading,
  onRunPrimary,
  onApplyAllFixes,
  onApplySingleHintFix,
  onToggleConstraintChip,
  onCopyMetaPrompt,
  onCancel,
  onClear,
  onOpenSettings,
  hasApiReady,
  activeModel,
  highlightedQuote,
}: InputPanelProps) {
  const t = UI_COPY[locale];
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);

  const hints = useMemo(
    () => runLocalLint(value, scenario, locale),
    [value, scenario, locale],
  );
  const liveScore = useMemo(() => computeLocalScore(value, hints), [value, hints]);
  const fixableCount = useMemo(
    () => hints.filter((h) => Boolean(getFixLabel(h.ruleId, h.type, locale))).length,
    [hints, locale],
  );
  const chars = countChars(value);
  const tokens = estimateTokens(value);
  const lines = Math.max(1, countLines(value));

  const scoreTone = !value.trim()
    ? 'text-ink-muted'
    : liveScore >= 75
      ? 'text-accent-sage'
      : liveScore >= 50
        ? 'text-accent-amber'
        : 'text-accent-crimson';

  const handleSelectHint = (hint: LocalHint) => {
    const el = textareaRef.current;
    if (el && typeof hint.start === 'number' && typeof hint.end === 'number') {
      el.focus();
      el.setSelectionRange(hint.start, hint.end);
      return;
    }
    if (getFixLabel(hint.ruleId, hint.type, locale)) {
      onApplySingleHintFix(hint);
    }
  };

  const handleScrollSync = () => {
    if (textareaRef.current && gutterRef.current) {
      gutterRef.current.scrollTop = textareaRef.current.scrollTop;
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      if (!value.trim() || isLoading) return;
      onRunPrimary();
    }
  };

  const lineNumbers = useMemo(
    () => Array.from({ length: Math.max(lines, 10) }, (_, i) => i + 1),
    [lines],
  );

  return (
    <div className="flex flex-col">
      {/* Mobile / tablet compact example strip */}
      <div className="flex items-center gap-1 overflow-x-auto border-b border-line-subtle bg-surface-2/40 px-4 py-2 xl:hidden">
        <span className="mr-1 shrink-0 text-[11px] text-ink-muted">
          {t.headerExamples}:
        </span>
        {EXAMPLE_PROMPTS.map((ex) => {
          const active = activeExampleId === ex.id;
          return (
            <button
              key={ex.id}
              type="button"
              onClick={() => onSelectExample(ex)}
              className={`shrink-0 rounded px-2 py-0.5 text-[11px] transition ${
                active
                  ? 'bg-surface-1 font-medium text-ink-primary shadow-sm'
                  : 'text-ink-muted hover:text-ink-primary'
              }`}
            >
              {ex.title[locale]}
            </button>
          );
        })}
      </div>

      {/* Editor Tab Header: file label + mode toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line-subtle px-4 py-2.5 sm:px-5">
        <div className="flex items-center gap-2.5">
          <span className="font-mono text-xs font-medium text-ink-primary">
            {t.inputTitle}
          </span>
          {value.trim() && (
            <span className={`font-mono text-[11px] tabular-nums ${scoreTone}`}>
              {t.liveScore} {liveScore}
            </span>
          )}
        </div>

        {/* Clean calm mode switcher */}
        <div
          className="inline-flex items-center rounded-md border border-line-subtle bg-surface-2/70 p-0.5 text-[11px]"
          role="radiogroup"
          aria-label="Engine mode"
        >
          <button
            type="button"
            role="radio"
            aria-checked={engineMode === 'native'}
            onClick={() => onEngineModeChange('native')}
            className={`rounded px-2 py-0.5 font-medium transition ${
              engineMode === 'native'
                ? 'bg-surface-1 text-ink-primary shadow-sm'
                : 'text-ink-muted hover:text-ink-primary'
            }`}
          >
            {t.modeNative}
            <span className="ml-1 font-mono text-[9px] text-accent-sage">
              {t.modeNativeTag}
            </span>
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={engineMode === 'byok'}
            onClick={() => onEngineModeChange('byok')}
            className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-medium transition ${
              engineMode === 'byok'
                ? 'bg-surface-1 text-ink-primary shadow-sm'
                : 'text-ink-muted hover:text-ink-primary'
            }`}
          >
            <KeyRound className="h-2.5 w-2.5" />
            <span>{t.modeByok}</span>
          </button>
        </div>
      </div>

      {/* Scenario underline tabs + Clear/Config */}
      <div className="flex items-center justify-between gap-2 border-b border-line-subtle px-4 sm:px-5">
        <div className="flex items-center gap-4 overflow-x-auto" role="radiogroup">
          {SCENARIOS.map((key) => {
            const meta = SCENARIO_LABELS[locale][key];
            const active = scenario === key;
            return (
              <button
                key={key}
                type="button"
                role="radio"
                aria-checked={active}
                title={meta.description}
                onClick={() => onScenarioChange(key)}
                className={`relative shrink-0 py-2.5 text-xs transition ${
                  active
                    ? 'font-medium text-ink-primary'
                    : 'text-ink-muted hover:text-ink-primary'
                }`}
              >
                {meta.label}
                {active && (
                  <span className="absolute inset-x-0 bottom-0 h-[1.5px] bg-ink-primary" />
                )}
              </button>
            );
          })}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {engineMode === 'byok' && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="rounded px-1.5 py-1 font-mono text-[10px] text-ink-muted transition hover:bg-surface-2 hover:text-ink-primary"
            >
              {hasApiReady ? activeModel : t.configureEndpoint}
            </button>
          )}
          <button
            type="button"
            onClick={onClear}
            disabled={!value}
            className="inline-flex items-center gap-1 rounded px-1.5 py-1 text-[11px] text-ink-muted transition hover:bg-surface-2 hover:text-ink-primary disabled:opacity-35"
          >
            <Eraser className="h-3 w-3" />
            <span className="hidden sm:inline">{t.clear}</span>
          </button>
        </div>
      </div>

      {/* IDE-style line-numbered editor */}
      <div className="relative flex min-h-[260px] bg-surface-1">
        <div
          ref={gutterRef}
          aria-hidden="true"
          className="w-10 shrink-0 select-none overflow-hidden border-r border-line-subtle bg-surface-2/35 py-4 pr-2.5 text-right font-mono text-[11px] leading-[1.75] text-ink-muted/65"
        >
          {lineNumbers.map((num) => (
            <div key={num}>{num}</div>
          ))}
        </div>

        <textarea
          ref={textareaRef}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onScroll={handleScrollSync}
          onKeyDown={handleKeyDown}
          spellCheck={false}
          placeholder={t.placeholder}
          className="min-h-[260px] flex-1 resize-y bg-transparent px-4 py-4 font-mono text-[13px] leading-[1.75] text-ink-primary placeholder:text-ink-muted/60 focus:outline-none"
        />
      </div>

      {/* Editor Status Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-y border-line-subtle bg-surface-2/35 px-4 py-1.5 font-mono text-[11px] text-ink-muted sm:px-5">
        <div className="flex items-center gap-3 tabular-nums">
          <span>
            {chars} {t.chars}
          </span>
          <span>
            ~{tokens} {t.estTokens}
          </span>
          <span>
            {lines} {t.lines}
          </span>
        </div>
        {highlightedQuote && value.includes(highlightedQuote) ? (
          <span className="max-w-[200px] truncate text-accent-amber">
            {t.locatedSnippet}: “{highlightedQuote}”
          </span>
        ) : (
          <span className="hidden sm:inline">{t.shortcutHint}</span>
        )}
      </div>

      {/* Guardrail Builder Blocks */}
      <div className="border-b border-line-subtle px-4 py-3 sm:px-5">
        <div className="mb-2 text-[11px] font-medium text-ink-muted">
          {t.builderLabel}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {CONSTRAINT_CHIPS.map((chip) => {
            const active = chip.detect.test(value);
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => onToggleConstraintChip(chip)}
                title={chip.snippet[locale]}
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] transition ${
                  active
                    ? 'border-ink-primary/30 bg-ink-primary/[0.08] font-medium text-ink-primary'
                    : 'border-line-subtle bg-transparent text-ink-secondary hover:border-line-strong hover:text-ink-primary'
                }`}
              >
                {active ? (
                  <Check className="h-3 w-3 text-accent-sage" />
                ) : (
                  <Plus className="h-3 w-3 opacity-50" />
                )}
                <span>{chip.label[locale]}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Compact inline diagnostics chips */}
      <div className="border-b border-line-subtle px-4 py-3 sm:px-5">
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-ink-muted">
            {t.lintHeader}
          </span>
          <div className="flex items-center gap-2">
            {fixableCount > 0 && (
              <button
                type="button"
                onClick={onApplyAllFixes}
                className="inline-flex items-center gap-1 rounded border border-line-strong px-1.5 py-0.5 text-[10px] font-medium text-ink-primary transition hover:bg-surface-2"
              >
                <Wand2 className="h-2.5 w-2.5" />
                {t.fixAllShort(fixableCount)}
              </button>
            )}
            <span className="font-mono text-[10px] text-ink-muted tabular-nums">
              {!value.trim()
                ? t.lintWaiting
                : hints.length === 0
                  ? '0'
                  : t.lintCount(hints.length)}
            </span>
          </div>
        </div>

        {!value.trim() ? (
          <p className="text-xs text-ink-muted">{t.lintIdle}</p>
        ) : hints.length === 0 ? (
          <p className="text-xs text-accent-sage">{t.lintClean}</p>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {hints.map((hint) => {
              const style = ISSUE_TYPE_STYLE[hint.type];
              return (
                <button
                  key={hint.id}
                  type="button"
                  onClick={() => handleSelectHint(hint)}
                  title={`${hint.reason}\n${hint.suggestion}`}
                  className={`inline-flex max-w-full items-center gap-1.5 rounded border px-2 py-0.5 font-mono text-[11px] transition ${style.chipClass}`}
                >
                  <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${style.dotClass}`} />
                  <span className="truncate">{hint.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Action Footer */}
      <div className="flex flex-col gap-2 px-4 py-3.5 sm:flex-row sm:px-5">
        {isLoading ? (
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex h-9 flex-1 items-center justify-center gap-2 rounded-lg border border-accent-crimson/40 bg-accent-crimson/10 px-4 text-xs font-medium text-accent-crimson transition hover:bg-accent-crimson/15"
          >
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            {t.runningModel}
            <Square className="ml-1 h-2.5 w-2.5 fill-current" />
            {t.cancel}
          </button>
        ) : engineMode === 'native' ? (
          <>
            <button
              type="button"
              onClick={onRunPrimary}
              disabled={!value.trim()}
              className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-ink-primary px-4 text-xs font-medium text-surface-1 transition hover:opacity-90 disabled:pointer-events-none disabled:opacity-40"
            >
              {t.runNative}
            </button>
            <button
              type="button"
              onClick={onCopyMetaPrompt}
              disabled={!value.trim()}
              title={t.copyWebAiTitle}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-line-strong bg-surface-1 px-3.5 text-xs font-medium text-ink-primary transition hover:bg-surface-2 disabled:pointer-events-none disabled:opacity-40"
            >
              <Copy className="h-3.5 w-3.5 text-ink-secondary" />
              {t.copyWebAi}
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={onRunPrimary}
              disabled={!value.trim()}
              className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-ink-primary px-4 text-xs font-medium text-surface-1 transition hover:opacity-90 disabled:pointer-events-none disabled:opacity-40"
            >
              {hasApiReady ? t.runByok : t.runByokNeedKey}
            </button>
            <button
              type="button"
              onClick={onApplyAllFixes}
              disabled={!value.trim() || fixableCount === 0}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-line-strong bg-surface-1 px-3.5 text-xs font-medium text-ink-primary transition hover:bg-surface-2 disabled:pointer-events-none disabled:opacity-40"
            >
              <Wand2 className="h-3.5 w-3.5 text-ink-secondary" />
              {t.localFixBtn}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
