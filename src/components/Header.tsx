import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  GitCompareArrows,
  Github,
  History,
  Languages,
  Moon,
  Settings2,
  Sun,
} from 'lucide-react';
import { EXAMPLE_PROMPTS } from '../core/examples';
import { UI_COPY } from '../core/i18n';
import type { ExamplePrompt, Locale, ThemeMode } from '../core/types';

interface HeaderProps {
  locale: Locale;
  onToggleLocale: () => void;
  activeExampleId: string | null;
  onSelectExample: (example: ExamplePrompt) => void;
  hasApiReady: boolean;
  activeModel: string;
  historyCount: number;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenHistory: () => void;
  onOpenCompare: () => void;
  onOpenSettings: () => void;
}

export function Header({
  locale,
  onToggleLocale,
  activeExampleId,
  onSelectExample,
  hasApiReady,
  activeModel,
  historyCount,
  theme,
  onToggleTheme,
  onOpenHistory,
  onOpenCompare,
  onOpenSettings,
}: HeaderProps) {
  const t = UI_COPY[locale];
  const [samplesOpen, setSamplesOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!samplesOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setSamplesOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSamplesOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onEsc);
    };
  }, [samplesOpen]);

  const activeExample = EXAMPLE_PROMPTS.find((e) => e.id === activeExampleId);

  return (
    <header className="sticky top-0 z-30 border-b border-line-subtle bg-surface-0/75 backdrop-blur-xl">
      <div className="mx-auto flex h-14 max-w-[1380px] items-center justify-between gap-4 px-4 sm:px-6">
        {/* Left: Brand + Spacious Sample Dropdown */}
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-[#7c80fa] to-[#4e50d8] shadow-brand">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M5 7h14M5 12h8.5M5 17h11"
                  stroke="#fff"
                  strokeWidth="2.3"
                  strokeLinecap="round"
                />
                <circle cx="19" cy="15.5" r="2.6" fill="#6ee7b7" />
              </svg>
            </div>
            <span className="text-[15px] font-semibold tracking-[-0.02em] text-ink-primary">
              PromptLint
            </span>
          </div>

          <span className="hidden h-4 w-px bg-line-subtle sm:inline-block" />

          {/* Clean Samples Dropdown */}
          <div className="relative" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => setSamplesOpen((v) => !v)}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line-subtle bg-surface-1/80 px-3 text-xs font-medium text-ink-secondary transition hover:border-line-strong hover:text-ink-primary"
            >
              <span>{activeExample ? activeExample.title[locale] : t.samplesMenu}</span>
              <ChevronDown
                className={`h-3.5 w-3.5 opacity-60 transition ${samplesOpen ? 'rotate-180' : ''}`}
              />
            </button>

            {samplesOpen && (
              <div className="absolute left-0 top-full mt-2 w-72 overflow-hidden rounded-xl border border-line-strong bg-surface-1 p-1.5 shadow-2xl animate-panel-in">
                <div className="px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                  {t.headerExamples}
                </div>
                {EXAMPLE_PROMPTS.map((ex) => {
                  const active = activeExampleId === ex.id;
                  const score = ex.result[locale].score;
                  return (
                    <button
                      key={ex.id}
                      type="button"
                      onClick={() => {
                        onSelectExample(ex);
                        setSamplesOpen(false);
                      }}
                      className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition ${
                        active
                          ? 'bg-brand/10 font-medium text-ink-primary'
                          : 'text-ink-secondary hover:bg-surface-2 hover:text-ink-primary'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="truncate font-medium text-ink-primary">
                          {ex.title[locale]}
                        </div>
                        <div className="truncate text-[11px] text-ink-muted">
                          {ex.tag[locale]} · {ex.result[locale].issues.length}{' '}
                          {locale === 'en' ? 'issues' : '问题'}
                        </div>
                      </div>
                      <span className="shrink-0 rounded-md bg-accent-crimson/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-accent-crimson tabular-nums">
                        {score}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right: Clean Calm Controls */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onOpenCompare}
            title={t.compareTitle}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-ink-secondary transition hover:bg-surface-2 hover:text-ink-primary"
          >
            <GitCompareArrows className="h-3.5 w-3.5" />
            <span className="hidden md:inline">{t.compare}</span>
          </button>

          <button
            type="button"
            onClick={onOpenHistory}
            title={t.historyTitle}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-ink-secondary transition hover:bg-surface-2 hover:text-ink-primary"
          >
            <History className="h-3.5 w-3.5" />
            <span className="hidden md:inline">{t.history}</span>
            {historyCount > 0 && (
              <span className="rounded-full bg-surface-3 px-1.5 font-mono text-[10px] text-ink-primary tabular-nums">
                {historyCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            title={t.settingsTitle}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line-subtle bg-surface-1/70 px-2.5 text-xs font-medium text-ink-secondary transition hover:border-line-strong hover:text-ink-primary"
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                hasApiReady ? 'bg-accent-sage' : 'bg-ink-muted/60'
              }`}
            />
            <Settings2 className="h-3.5 w-3.5" />
            <span className="hidden max-w-[100px] truncate font-mono text-[11px] sm:inline">
              {hasApiReady ? activeModel : t.noKey}
            </span>
          </button>

          <span className="mx-1 hidden h-4 w-px bg-line-subtle sm:inline-block" />

          <button
            type="button"
            onClick={onToggleLocale}
            title={t.langSwitchTitle}
            className="inline-flex h-8 items-center gap-1 rounded-lg px-2 font-mono text-[11px] font-medium text-ink-secondary transition hover:bg-surface-2 hover:text-ink-primary"
          >
            <Languages className="h-3.5 w-3.5" />
            <span>{t.langSwitchLabel}</span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? t.themeToLight : t.themeToDark}
            title={theme === 'dark' ? t.themeToLight : t.themeToDark}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-ink-secondary transition hover:bg-surface-2 hover:text-ink-primary"
          >
            {theme === 'dark' ? (
              <Sun className="h-3.5 w-3.5" />
            ) : (
              <Moon className="h-3.5 w-3.5" />
            )}
          </button>

          <a
            href="https://github.com/Eric-gui-1/promptlint"
            target="_blank"
            rel="noreferrer"
            aria-label={t.githubLabel}
            title={t.githubLabel}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-ink-secondary transition hover:bg-surface-2 hover:text-ink-primary"
          >
            <Github className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>
    </header>
  );
}
