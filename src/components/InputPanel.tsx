import { useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Copy,
  Eraser,
  KeyRound,
  Loader2,
  Plus,
  Sparkles,
  Square,
  Wand2,
} from 'lucide-react';
import {
  CONSTRAINT_CHIPS,
  getFixLabel,
  type ConstraintChip,
} from '../core/fixer';
import { SCENARIO_LABELS, UI_COPY } from '../core/i18n';
import { computeLocalScore, runLocalLint } from '../core/rules';
import { countChars, estimateTokens } from '../core/tokens';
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

const SCENARIOS: Scenario[] = [
  'general',
  'coding',
  'agent',
  'analysis',
  'writing',
  'academic',
];

export function InputPanel({
  locale,
  value,
  onChange,
  scenario,
  onScenarioChange,
  engineMode,
  onEngineModeChange,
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
  const [guardrailsOpen, setGuardrailsOpen] = useState(false);

  const hints = useMemo(
    () => runLocalLint(value, scenario, locale),
    [value, scenario, locale],
  );
  const liveScore = useMemo(() => computeLocalScore(value, hints), [value, hints]);
  const fixableCount = useMemo(
    () => hints.filter((h) => Boolean(getFixLabel(h.ruleId, h.type, locale))).length,
    [hints, locale],
  );
  const activeGuardrails = useMemo(
    () => CONSTRAINT_CHIPS.filter((c) => c.detect.test(value)).length,
    [value],
  );

  const chars = countChars(value);
  const tokens = estimateTokens(value);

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

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      if (!value.trim() || isLoading) return;
      onRunPrimary();
    }
  };

  return (
    <section className="studio-sheet flex flex-col gap-4 p-5 sm:p-6">
      {/* Top Bar: Mode Switch + Clear */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          className="inline-flex rounded-xl bg-surface-2 p-1 text-xs"
          role="radiogroup"
          aria-label="Engine mode"
        >
          <button
            type="button"
            role="radio"
            aria-checked={engineMode === 'native'}
            onClick={() => onEngineModeChange('native')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium transition ${
              engineMode === 'native'
                ? 'bg-surface-1 text-ink-primary shadow-sm'
                : 'text-ink-muted hover:text-ink-primary'
            }`}
          >
            <span>{t.modeNative}</span>
            <span className="rounded-md bg-accent-sage/12 px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-accent-sage">
              {t.modeNativeTag}
            </span>
          </button>

          <button
            type="button"
            role="radio"
            aria-checked={engineMode === 'byok'}
            onClick={() => onEngineModeChange('byok')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium transition ${
              engineMode === 'byok'
                ? 'bg-surface-1 text-ink-primary shadow-sm'
                : 'text-ink-muted hover:text-ink-primary'
            }`}
          >
            <KeyRound className="h-3 w-3" />
            <span>{t.modeByok}</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          {engineMode === 'byok' && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="rounded-lg px-2 py-1 font-mono text-[11px] text-ink-muted transition hover:bg-surface-2 hover:text-ink-primary"
            >
              {hasApiReady ? activeModel : t.configureEndpoint}
            </button>
          )}
          <button
            type="button"
            onClick={onClear}
            disabled={!value}
            className="inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs text-ink-muted transition hover:bg-surface-2 hover:text-ink-primary disabled:opacity-35"
          >
            <Eraser className="h-3.5 w-3.5" />
            <span>{t.clear}</span>
          </button>
        </div>
      </div>

      {/* Clean 6-Scenario Pill Selector */}
      <div
        className="grid grid-cols-3 gap-1.5 sm:grid-cols-6"
        role="radiogroup"
        aria-label="Scenario"
      >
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
              className={`rounded-lg border py-1.5 text-center text-xs font-medium transition ${
                active
                  ? 'border-brand/40 bg-brand/[0.11] text-brand'
                  : 'border-transparent bg-surface-2/70 text-ink-secondary hover:bg-surface-2 hover:text-ink-primary'
              }`}
            >
              {meta.shortLabel}
            </button>
          );
        })}
      </div>

      {/* Spacious Inset Prompt Editor */}
      <div className="group flex flex-col rounded-xl border border-line-subtle bg-surface-2/55 transition focus-within:border-brand/45 focus-within:ring-4 focus-within:ring-brand/10">
        <textarea
          ref={textareaRef}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          rows={11}
          spellCheck={false}
          placeholder={t.placeholder}
          className="w-full flex-1 resize-y bg-transparent px-4 pt-4 pb-2 font-mono text-[13.5px] leading-[1.8] text-ink-primary placeholder:text-ink-muted/65 focus:outline-none"
        />

        {/* Quiet integrated editor footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 pb-3 pt-1 font-mono text-[11px] text-ink-muted">
          <div className="flex items-center gap-3 tabular-nums">
            <span>
              {chars} {t.chars}
            </span>
            <span>
              ~{tokens} {t.estTokens}
            </span>
            {value.trim() && (
              <span className={`font-medium ${scoreTone}`}>
                {t.liveScore} {liveScore}
              </span>
            )}
          </div>
          {highlightedQuote && value.includes(highlightedQuote) ? (
            <span className="max-w-[180px] truncate text-accent-amber">
              “{highlightedQuote}”
            </span>
          ) : (
            <span className="hidden opacity-75 sm:inline">{t.shortcutHint}</span>
          )}
        </div>
      </div>

      {/* Inline Warnings Strip (clean, airy, only shows chips when issues exist) */}
      {value.trim() && hints.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {hints.slice(0, 6).map((hint) => {
            const style = ISSUE_TYPE_STYLE[hint.type];
            return (
              <button
                key={hint.id}
                type="button"
                onClick={() => handleSelectHint(hint)}
                title={`${hint.reason}\n${hint.suggestion}`}
                className={`inline-flex max-w-[200px] items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition ${style.chipClass}`}
              >
                <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${style.dotClass}`} />
                <span className="truncate">{hint.label}</span>
              </button>
            );
          })}
          {hints.length > 6 && (
            <span className="px-1.5 font-mono text-[11px] text-ink-muted">
              +{hints.length - 6}
            </span>
          )}
          {fixableCount > 0 && (
            <button
              type="button"
              onClick={onApplyAllFixes}
              className="ml-auto inline-flex items-center gap-1 rounded-full bg-surface-2 px-2.5 py-0.5 text-[11px] font-medium text-ink-primary transition hover:bg-surface-3"
            >
              <Wand2 className="h-3 w-3 text-brand" />
              {t.fixAllShort(fixableCount)}
            </button>
          )}
        </div>
      )}

      {/* Primary Action Row */}
      <div className="flex flex-col gap-2.5 sm:flex-row">
        {isLoading ? (
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-accent-crimson/40 bg-accent-crimson/10 px-4 text-sm font-medium text-accent-crimson transition hover:bg-accent-crimson/15"
          >
            <Loader2 className="h-4 w-4 animate-spin" />
            {t.runningModel}
            <Square className="ml-1 h-3 w-3 fill-current" />
            {t.cancel}
          </button>
        ) : engineMode === 'native' ? (
          <>
            <button
              type="button"
              onClick={onRunPrimary}
              disabled={!value.trim()}
              className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-brand px-5 text-sm font-medium text-white shadow-brand transition hover:bg-brand-hover disabled:pointer-events-none disabled:opacity-45"
            >
              <Sparkles className="h-4 w-4" />
              {t.runNative}
            </button>
            <button
              type="button"
              onClick={onCopyMetaPrompt}
              disabled={!value.trim()}
              title={t.copyWebAiTitle}
              className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border border-line-strong bg-surface-1 px-4 text-sm font-medium text-ink-primary transition hover:bg-surface-2 disabled:pointer-events-none disabled:opacity-45"
            >
              <Copy className="h-4 w-4 text-ink-secondary" />
              <span>{t.copyWebAi}</span>
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={onRunPrimary}
              disabled={!value.trim()}
              className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-brand px-5 text-sm font-medium text-white shadow-brand transition hover:bg-brand-hover disabled:pointer-events-none disabled:opacity-45"
            >
              <Sparkles className="h-4 w-4" />
              {hasApiReady ? t.runByok : t.runByokNeedKey}
            </button>
            <button
              type="button"
              onClick={onApplyAllFixes}
              disabled={!value.trim() || fixableCount === 0}
              className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border border-line-strong bg-surface-1 px-4 text-sm font-medium text-ink-primary transition hover:bg-surface-2 disabled:pointer-events-none disabled:opacity-45"
            >
              <Wand2 className="h-4 w-4 text-ink-secondary" />
              <span>{t.localFixBtn}</span>
            </button>
          </>
        )}
      </div>

      {/* Collapsible Guardrail Blocks Drawer (keeps canvas uncluttered!) */}
      <div className="border-t border-line-subtle pt-3">
        <button
          type="button"
          onClick={() => setGuardrailsOpen((v) => !v)}
          className="flex w-full items-center justify-between text-xs font-medium text-ink-secondary transition hover:text-ink-primary"
        >
          <span className="inline-flex items-center gap-2">
            <span>{t.guardrailToggle}</span>
            {activeGuardrails > 0 && (
              <span className="rounded-full bg-accent-sage/12 px-2 py-0.5 font-mono text-[10px] font-semibold text-accent-sage tabular-nums">
                {activeGuardrails}
              </span>
            )}
          </span>
          <ChevronDown
            className={`h-3.5 w-3.5 opacity-60 transition ${guardrailsOpen ? 'rotate-180' : ''}`}
          />
        </button>

        {guardrailsOpen && (
          <div className="mt-3 flex flex-wrap gap-1.5 animate-panel-in">
            {CONSTRAINT_CHIPS.map((chip) => {
              const active = chip.detect.test(value);
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => onToggleConstraintChip(chip)}
                  title={chip.snippet[locale]}
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                    active
                      ? 'border-accent-sage/40 bg-accent-sage/12 text-accent-sage'
                      : 'border-line-subtle bg-surface-2/60 text-ink-secondary hover:border-line-strong hover:text-ink-primary'
                  }`}
                >
                  {active ? (
                    <Check className="h-3 w-3" />
                  ) : (
                    <Plus className="h-3 w-3 opacity-55" />
                  )}
                  <span>{chip.label[locale]}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
