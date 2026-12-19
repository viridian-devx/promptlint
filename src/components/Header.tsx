import {
  GitCompareArrows,
  Github,
  History,
  Moon,
  Settings,
  Sun,
  TerminalSquare,
} from 'lucide-react';
import { EXAMPLE_PROMPTS } from '../core/examples';
import type { ExamplePrompt, ThemeMode } from '../core/types';

interface HeaderProps {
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
  return (
    <header className="sticky top-0 z-30 border-b border-line-subtle bg-surface-1/85 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-[1480px] items-center justify-between gap-3 px-4 sm:px-6">
        {/* Brand */}
        <div className="flex shrink-0 items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-line-strong bg-surface-2 text-emerald-500 shadow-sm">
            <TerminalSquare className="h-4 w-4" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="font-mono text-sm font-semibold tracking-tight text-ink-primary">
              PromptLint
            </span>
            <span className="hidden rounded border border-line-subtle bg-surface-2 px-1.5 py-0.5 font-mono text-[10px] font-medium text-ink-muted sm:inline-block">
              v0.1
            </span>
          </div>
        </div>

        {/* Built-in example quick switcher (desktop) */}
        <div className="hidden min-w-0 items-center gap-1.5 xl:flex">
          <span className="mr-1 text-xs text-ink-muted">演示样例:</span>
          {EXAMPLE_PROMPTS.map((ex) => {
            const isActive = activeExampleId === ex.id;
            return (
              <button
                key={ex.id}
                type="button"
                onClick={() => onSelectExample(ex)}
                className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition ${
                  isActive
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                    : 'border-line-subtle bg-surface-2/60 text-ink-secondary hover:border-line-strong hover:text-ink-primary'
                }`}
              >
                <span className="font-mono text-[10px] opacity-65">{ex.tag}</span>
                <span>{ex.title}</span>
              </button>
            );
          })}
        </div>

        {/* Actions */}
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={onOpenCompare}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line-subtle bg-surface-2/70 px-2.5 text-xs font-medium text-ink-secondary transition hover:border-line-strong hover:text-ink-primary"
            title="多模型对比诊断"
          >
            <GitCompareArrows className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">多模型对比</span>
          </button>

          <button
            type="button"
            onClick={onOpenHistory}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line-subtle bg-surface-2/70 px-2.5 text-xs font-medium text-ink-secondary transition hover:border-line-strong hover:text-ink-primary"
            title="历史记录（最近 10 条）"
          >
            <History className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">历史</span>
            {historyCount > 0 && (
              <span className="rounded bg-surface-3 px-1 font-mono text-[10px] text-ink-secondary">
                {historyCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line-subtle bg-surface-2/70 px-2.5 text-xs font-medium text-ink-secondary transition hover:border-line-strong hover:text-ink-primary"
            title="API 端点设置 (BYOK)"
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                hasApiReady ? 'bg-emerald-500' : 'bg-amber-500'
              }`}
            />
            <Settings className="h-3.5 w-3.5" />
            <span className="hidden max-w-[120px] truncate font-mono text-[11px] md:inline">
              {hasApiReady ? activeModel : '未配 Key'}
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-line-subtle bg-surface-2/70 text-ink-secondary transition hover:border-line-strong hover:text-ink-primary"
            aria-label={theme === 'dark' ? '切换为浅色模式' : '切换为深色模式'}
            title={theme === 'dark' ? '浅色模式' : '深色模式'}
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
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-line-subtle bg-surface-2/70 text-ink-secondary transition hover:border-line-strong hover:text-ink-primary"
            aria-label="GitHub 仓库"
            title="GitHub 仓库"
          >
            <Github className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>
    </header>
  );
}
