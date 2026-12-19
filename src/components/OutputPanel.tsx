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
import type {
  AnalysisSource,
  DiagnosisResult,
  DiffGranularity,
  DiffLayout,
  DiffTarget,
  OutputTab,
  Scenario,
} from '../core/types';

interface OutputPanelProps {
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
  originalInput,
  scenario,
  source,
  model,
  result,
  onApplyToInput,
  onCopyMetaPrompt,
  onNotify,
}: OutputPanelProps) {
  const [activeTab, setActiveTab] = useState<OutputTab>('concise');
  const [diffTarget, setDiffTarget] = useState<DiffTarget>('concise');
  const [diffGranularity, setDiffGranularity] = useState<DiffGranularity>('char');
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
      onNotify(`已复制${label}`);
      window.setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      onNotify('复制失败', '浏览器未授予剪贴板权限，请手动选中文本复制。');
    }
  };

  const handleExportMarkdown = () => {
    const md = buildMarkdownReport({
      input: originalInput,
      scenario,
      source,
      model,
      result,
    });
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    downloadMarkdownFile(`promptlint-report-${stamp}.md`, md);
    onNotify('已导出 Markdown 报告', `promptlint-report-${stamp}.md`);
  };

  const handleCopyMarkdown = () => {
    const md = buildMarkdownReport({
      input: originalInput,
      scenario,
      source,
      model,
      result,
    });
    void handleCopy(md, 'md', ' Markdown 报告');
  };

  const deltaColor =
    activeMetrics.charDeltaPct < 0
      ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
      : activeMetrics.charDeltaPct > 0
        ? 'border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300'
        : 'border-line-subtle bg-surface-2 text-ink-secondary';

  const tabs: Array<{ id: OutputTab; label: string; hint?: string }> = [
    {
      id: 'concise',
      label: '精简重构版',
      hint: conciseMetrics ? formatDeltaPercent(conciseMetrics.charDeltaPct) : undefined,
    },
    {
      id: 'strict',
      label: '严谨约束版',
      hint: strictMetrics ? formatDeltaPercent(strictMetrics.charDeltaPct) : undefined,
    },
    {
      id: 'diff',
      label: 'Diff 对比',
    },
  ];

  return (
    <section className="animate-panel-in flex flex-col rounded-xl border border-line-subtle bg-surface-1 shadow-sm">
      {/* Tab Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line-subtle px-3 py-2.5">
        <div
          className="inline-flex rounded-lg border border-line-subtle bg-surface-2/80 p-0.5"
          role="tablist"
          aria-label="输出结果视图"
        >
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition ${
                  active
                    ? 'bg-surface-1 text-ink-primary shadow-sm'
                    : 'text-ink-muted hover:text-ink-primary'
                }`}
              >
                <span>{tab.label}</span>
                {tab.hint && (
                  <span
                    className={`font-mono text-[10px] ${
                      tab.hint.startsWith('-')
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {tab.hint}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Utility Buttons */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onCopyMetaPrompt}
            title="打包 PromptLint 诊断指令与原文，免 API Key 直接粘到 ChatGPT / DeepSeek / Claude / Gemini 网页版"
            className="inline-flex h-7 items-center gap-1 rounded-md border border-line-subtle bg-surface-2/70 px-2 text-[11px] font-medium text-ink-secondary transition hover:border-line-strong hover:text-ink-primary"
          >
            <Send className="h-3 w-3 text-emerald-500" />
            <span className="hidden sm:inline">给网页 AI</span>
          </button>

          <button
            type="button"
            onClick={() => onApplyToInput(currentText)}
            title="将此优化版本回填到左侧输入框，再次检验评分"
            className="inline-flex h-7 items-center gap-1 rounded-md border border-line-subtle bg-surface-2/70 px-2 text-[11px] font-medium text-ink-secondary transition hover:border-line-strong hover:text-ink-primary"
          >
            <RotateCcw className="h-3 w-3" />
            <span className="hidden sm:inline">回填重测</span>
          </button>

          <button
            type="button"
            onClick={handleCopyMarkdown}
            title="复制完整 Markdown 诊断报告"
            className="inline-flex h-7 items-center gap-1 rounded-md border border-line-subtle bg-surface-2/70 px-2 text-[11px] font-medium text-ink-secondary transition hover:border-line-strong hover:text-ink-primary"
          >
            {copiedKey === 'md' ? (
              <Check className="h-3 w-3 text-emerald-500" />
            ) : (
              <FileText className="h-3 w-3" />
            )}
            <span className="hidden sm:inline">复制 MD</span>
          </button>

          <button
            type="button"
            onClick={handleExportMarkdown}
            title="下载完整 .md 诊断报告"
            className="inline-flex h-7 items-center gap-1 rounded-md border border-line-subtle bg-surface-2/70 px-2 text-[11px] font-medium text-ink-secondary transition hover:border-line-strong hover:text-ink-primary"
          >
            <Download className="h-3 w-3" />
            <span className="hidden sm:inline">导出报告</span>
          </button>

          <button
            type="button"
            onClick={() =>
              void handleCopy(
                currentText,
                'main',
                activeTab === 'strict' || (activeTab === 'diff' && diffTarget === 'strict')
                  ? '严谨约束版'
                  : '精简重构版',
              )
            }
            className="inline-flex h-7 items-center gap-1 rounded-md bg-ink-primary px-2.5 text-[11px] font-medium text-surface-1 transition hover:opacity-90"
          >
            {copiedKey === 'main' ? (
              <Check className="h-3 w-3" />
            ) : (
              <Copy className="h-3 w-3" />
            )}
            {copiedKey === 'main' ? '已复制' : '复制'}
          </button>
        </div>
      </div>

      {/* Metrics Strip (always visible; extra pronounced in Diff view) */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line-subtle bg-surface-2/35 px-4 py-2 font-mono text-[11px]">
        <div className="flex flex-wrap items-center gap-2 text-ink-secondary">
          <span>
            原文 <strong className="text-ink-primary">{activeMetrics.originalChars}</strong> 字符
          </span>
          <ArrowRight className="h-3 w-3 text-ink-muted" />
          <span>
            优化后 <strong className="text-ink-primary">{activeMetrics.optimizedChars}</strong> 字符
          </span>
          <span className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${deltaColor}`}>
            {formatDeltaPercent(activeMetrics.charDeltaPct)}
          </span>
        </div>

        <div className="flex items-center gap-2 text-ink-muted">
          <span>
            ≈ {activeMetrics.originalTokens} → {activeMetrics.optimizedTokens} Token
          </span>
          <span className="opacity-70">
            ({formatDeltaPercent(activeMetrics.tokenDeltaPct)})
          </span>
        </div>
      </div>

      {/* Placeholder preservation alert */}
      {activeMetrics.missingPlaceholders.length > 0 && (
        <div className="mx-4 mt-3 flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
          <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <div>
            检测到原文中的占位符未在新版本中完整保留：
            <span className="ml-1 font-mono font-medium">
              {activeMetrics.missingPlaceholders.join('、')}
            </span>
          </div>
        </div>
      )}

      {/* Body */}
      <div className="p-4">
        {activeTab === 'diff' ? (
          <div className="space-y-3">
            {/* Diff Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-ink-muted">对比目标:</span>
                <button
                  type="button"
                  onClick={() => setDiffTarget('concise')}
                  className={`rounded-md border px-2 py-0.5 text-[11px] font-medium transition ${
                    diffTarget === 'concise'
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                      : 'border-line-subtle bg-surface-2/60 text-ink-secondary hover:text-ink-primary'
                  }`}
                >
                  精简版 ({formatDeltaPercent(conciseMetrics?.charDeltaPct ?? 0)})
                </button>
                <button
                  type="button"
                  onClick={() => setDiffTarget('strict')}
                  className={`rounded-md border px-2 py-0.5 text-[11px] font-medium transition ${
                    diffTarget === 'strict'
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                      : 'border-line-subtle bg-surface-2/60 text-ink-secondary hover:text-ink-primary'
                  }`}
                >
                  严谨版 ({formatDeltaPercent(strictMetrics?.charDeltaPct ?? 0)})
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <div className="inline-flex rounded-md border border-line-subtle bg-surface-2 p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setDiffGranularity('word')}
                    className={`rounded px-1.5 py-0.5 transition ${
                      diffGranularity === 'word'
                        ? 'bg-surface-1 font-medium text-ink-primary shadow-sm'
                        : 'text-ink-muted'
                    }`}
                  >
                    词级
                  </button>
                  <button
                    type="button"
                    onClick={() => setDiffGranularity('char')}
                    className={`rounded px-1.5 py-0.5 transition ${
                      diffGranularity === 'char'
                        ? 'bg-surface-1 font-medium text-ink-primary shadow-sm'
                        : 'text-ink-muted'
                    }`}
                  >
                    字符级
                  </button>
                </div>

                <div className="inline-flex rounded-md border border-line-subtle bg-surface-2 p-0.5">
                  <button
                    type="button"
                    onClick={() => setDiffLayout('unified')}
                    title="行内统一视图"
                    className={`rounded p-1 transition ${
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
                    title="左右并排对比"
                    className={`rounded p-1 transition ${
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
              <div className="rounded-lg border border-line-subtle bg-surface-2/60 p-4 font-mono text-[13px] leading-[1.85] text-ink-primary whitespace-pre-wrap break-words">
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
                <div className="rounded-lg border border-line-subtle bg-surface-2/60 p-3.5">
                  <div className="mb-2 flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-rose-600 dark:text-rose-400">
                    <span>原始 Prompt</span>
                    <span>{activeMetrics.originalChars} chars</span>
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

                <div className="rounded-lg border border-line-subtle bg-surface-2/60 p-3.5">
                  <div className="mb-2 flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                    <span>{diffTarget === 'concise' ? '精简重构版' : '严谨约束版'}</span>
                    <span>{activeMetrics.optimizedChars} chars</span>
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
                <span className="diff-remove px-1.5 py-0 font-mono text-[10px]">删减</span>
                去除的冗余与模糊表达
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="diff-add px-1.5 py-0 font-mono text-[10px]">新增</span>
                补全的边界与输出格式
              </span>
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            <p className="text-xs text-ink-muted">
              {activeTab === 'concise'
                ? '高信息密度版本：保留全部核心意图，最大化删除冗余噪音，适合日常高频直聊。'
                : '生产级严谨版本：明确任务边界、禁止幻觉/迎合/客套废话与结构化输出，适合复杂工作流与 API 调用。'}
            </p>
            <pre className="overflow-x-auto rounded-lg border border-line-subtle bg-surface-2/60 p-4 font-mono text-[13px] leading-[1.75] text-ink-primary whitespace-pre-wrap break-words">
              {currentText}
            </pre>
          </div>
        )}
      </div>
    </section>
  );
}
