import {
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

  return (
    <header className="sticky top-0 z-30 border-b border-line-subtle bg-surface-1/90 backdrop-blur-md">
      <div className="mx-auto flex h-12 max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-5">
        {/* Brand */}
        <div className="flex shrink-0 items-center gap-3">
          <div className="flex items-center gap-2">
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
              className="text-ink-primary"
            >
              <rect
                x="2"
                y="2"
                width="20"
                height="20"
                rx="5"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeOpacity="0.28"
              />
              <path
                d="M7 8h10M7 12h6M7 16h8"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
              <circle cx="17.5" cy="14" r="2.2" fill="rgb(var(--accent-sage))" />
            </svg>
            <span className="font-mono text-[13px] font-semibold tracking-tight text-ink-primary">
              PromptLint
            </span>
          </div>

          <span className="hidden h-4 w-px bg-line-subtle xl:inline-block" />

          {/* Minimal inline example tabs (desktop) */}
          <nav
            aria-label={t.headerExamples}
            className="hidden items-center gap-0.5 xl:flex"
          >
            {EXAMPLE_PROMPTS.map((ex) => {
              const active = activeExampleId === ex.id;
              return (
                <button
                  key={ex.id}
                  type="button"
                  onClick={() => onSelectExample(ex)}
                  className={`rounded-md px-2.5 py-1 text-xs transition ${
                    active
                      ? 'bg-surface-2 font-medium text-ink-primary'
                      : 'text-ink-muted hover:bg-surface-2/60 hover:text-ink-primary'
                  }`}
                >
                  {ex.title[locale]}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Right Controls */}
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={onOpenCompare}
            title={t.compareTitle}
            className="inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-xs text-ink-secondary transition hover:bg-surface-2 hover:text-ink-primary"
          >
            <GitCompareArrows className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{t.compare}</span>
          </button>

          <button
            type="button"
            onClick={onOpenHistory}
            title={t.historyTitle}
            className="inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-xs text-ink-secondary transition hover:bg-surface-2 hover:text-ink-primary"
          >
            <History className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{t.history}</span>
            {historyCount > 0 && (
              <span className="font-mono text-[10px] text-ink-muted tabular-nums">
                {historyCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            title={t.settingsTitle}
            className="inline-flex h-7 items-center gap-1.5 rounded-md border border-line-subtle px-2 text-xs text-ink-secondary transition hover:border-line-strong hover:text-ink-primary"
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                hasApiReady ? 'bg-accent-sage' : 'bg-ink-muted/60'
              }`}
            />
            <Settings2 className="h-3.5 w-3.5" />
            <span className="hidden max-w-[110px] truncate font-mono text-[11px] md:inline">
              {hasApiReady ? activeModel : t.noKey}
            </span>
          </button>

          <span className="mx-1 h-4 w-px bg-line-subtle" />

          <button
            type="button"
            onClick={onToggleLocale}
            title={t.langSwitchTitle}
            className="inline-flex h-7 items-center gap-1 rounded-md px-2 font-mono text-[11px] font-medium text-ink-secondary transition hover:bg-surface-2 hover:text-ink-primary"
          >
            <Languages className="h-3.5 w-3.5" />
            <span>{t.langSwitchLabel}</span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? t.themeToLight : t.themeToDark}
            title={theme === 'dark' ? t.themeToLight : t.themeToDark}
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-ink-secondary transition hover:bg-surface-2 hover:text-ink-primary"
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
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-ink-secondary transition hover:bg-surface-2 hover:text-ink-primary"
          >
            <Github className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>
    </header>
  );
}
