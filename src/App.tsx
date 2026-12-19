import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CompareModal } from './components/CompareModal';
import { DiagnosisPanel } from './components/DiagnosisPanel';
import { Header } from './components/Header';
import { HistoryDrawer } from './components/HistoryDrawer';
import { InputPanel } from './components/InputPanel';
import { OutputPanel } from './components/OutputPanel';
import { SettingsModal } from './components/SettingsModal';
import { Toast, type ToastMessage, type ToastTone } from './components/Toast';
import { EXAMPLE_PROMPTS } from './core/examples';
import {
  applyHintFix,
  applyIssueFix,
  buildMetaPromptBundle,
  canFixIssue,
  fixAllHints,
  toggleConstraintChip,
  type ConstraintChip,
} from './core/fixer';
import { diagnoseWithLLM, requiresApiKey } from './core/llm';
import { runLocalDiagnosis } from './core/localAnalyzer';
import {
  loadApiConfig,
  loadApiProfiles,
  loadEngineMode,
  loadHistory,
  loadTheme,
  pushHistory,
  saveApiConfig,
  saveApiProfiles,
  saveEngineMode,
  saveHistory,
  saveTheme,
} from './core/storage';
import type {
  AnalysisSource,
  AnalysisUsage,
  ApiConfig,
  ApiProfile,
  DiagnosisResult,
  EngineMode,
  ExamplePrompt,
  HistoryItem,
  LocalHint,
  PromptIssue,
  Scenario,
  ThemeMode,
} from './core/types';

const INITIAL_EXAMPLE = EXAMPLE_PROMPTS[0];

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(() => loadTheme());
  const [apiConfig, setApiConfig] = useState<ApiConfig>(() => loadApiConfig());
  const [profiles, setProfiles] = useState<ApiProfile[]>(() => loadApiProfiles());
  const [history, setHistory] = useState<HistoryItem[]>(() => loadHistory());

  const initialApiReady =
    Boolean(apiConfig.baseUrl.trim()) &&
    Boolean(apiConfig.model.trim()) &&
    (!requiresApiKey(apiConfig) || Boolean(apiConfig.apiKey.trim()));

  const [engineMode, setEngineMode] = useState<EngineMode>(() =>
    loadEngineMode(initialApiReady ? 'byok' : 'native'),
  );

  // Pre-load the first curated example so reviewers see value immediately with zero setup
  const [input, setInput] = useState<string>(INITIAL_EXAMPLE.input);
  const [scenario, setScenario] = useState<Scenario>(INITIAL_EXAMPLE.scenario);
  const [activeExampleId, setActiveExampleId] = useState<string | null>(
    INITIAL_EXAMPLE.id,
  );
  const [result, setResult] = useState<DiagnosisResult | null>(
    INITIAL_EXAMPLE.result,
  );
  const [analyzedInput, setAnalyzedInput] = useState<string>(INITIAL_EXAMPLE.input);
  const [resultSource, setResultSource] = useState<AnalysisSource | null>('example');
  const [resultModel, setResultModel] = useState<string | undefined>(undefined);
  const [resultUsage, setResultUsage] = useState<AnalysisUsage | undefined>(undefined);

  const [isLoading, setIsLoading] = useState(false);
  const [highlightedQuote, setHighlightedQuote] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const hasApiReady =
    Boolean(apiConfig.baseUrl.trim()) &&
    Boolean(apiConfig.model.trim()) &&
    (!requiresApiKey(apiConfig) || Boolean(apiConfig.apiKey.trim()));

  const fixableCount = useMemo(
    () => (result ? result.issues.filter((i) => canFixIssue(i)).length : 0),
    [result],
  );

  // Sync theme class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    saveTheme(theme);
  }, [theme]);

  useEffect(() => {
    saveEngineMode(engineMode);
  }, [engineMode]);

  // Cleanup active request & timers on unmount
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const showToast = useCallback((tone: ToastTone, title: string, detail?: string) => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToast({ id: Date.now(), tone, title, detail });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, tone === 'error' ? 7500 : 3200);
  }, []);

  const handleSelectExample = useCallback((example: ExamplePrompt) => {
    abortRef.current?.abort();
    setIsLoading(false);
    setInput(example.input);
    setAnalyzedInput(example.input);
    setScenario(example.scenario);
    setActiveExampleId(example.id);
    setResult(example.result);
    setResultSource('example');
    setResultModel(undefined);
    setResultUsage(undefined);
    setHighlightedQuote(null);
  }, []);

  const handleInputChange = useCallback((next: string) => {
    setInput(next);
    setActiveExampleId(null);
  }, []);

  const handleClear = useCallback(() => {
    abortRef.current?.abort();
    setIsLoading(false);
    setInput('');
    setAnalyzedInput('');
    setActiveExampleId(null);
    setResult(null);
    setResultSource(null);
    setResultModel(undefined);
    setResultUsage(undefined);
    setHighlightedQuote(null);
  }, []);

  const recordHistory = useCallback(
    (entry: Omit<HistoryItem, 'id' | 'timestamp'>) => {
      const item: HistoryItem = {
        ...entry,
        id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: Date.now(),
      };
      setHistory((prev) => pushHistory(prev, item));
    },
    [],
  );

  const handleDiagnoseLocal = useCallback(() => {
    const trimmed = input.trim();
    if (!trimmed) return;
    const started = performance.now();
    const localResult = runLocalDiagnosis(trimmed, scenario);
    const latencyMs = Math.round(performance.now() - started);

    setActiveExampleId(null);
    setAnalyzedInput(trimmed);
    setResult(localResult);
    setResultSource('local');
    setResultModel(undefined);
    setResultUsage({ latencyMs });
    setHighlightedQuote(null);

    recordHistory({
      input: trimmed,
      scenario,
      source: 'local',
      usage: { latencyMs },
      result: localResult,
    });

    showToast('success', `本地诊断完成 · ${localResult.score} 分`, '可点击右侧「应用修复」原地改写，或复制给网页 AI 深度重构。');
  }, [input, scenario, recordHistory, showToast]);

  const handleDiagnoseLLM = useCallback(async () => {
    const trimmed = input.trim();
    if (!trimmed) return;

    if (requiresApiKey(apiConfig) && !apiConfig.apiKey.trim()) {
      showToast('info', '请先配置自己的 API Key', '你也可随时切回「原生方案（免 Key）」使用本地诊断与修复。');
      setSettingsOpen(true);
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setIsLoading(true);
    setHighlightedQuote(null);

    try {
      const resp = await diagnoseWithLLM({
        prompt: trimmed,
        scenario,
        config: apiConfig,
        signal: controller.signal,
      });

      setActiveExampleId(null);
      setAnalyzedInput(trimmed);
      setResult(resp.result);
      setResultSource('llm');
      setResultModel(apiConfig.model);
      setResultUsage(resp.usage);

      recordHistory({
        input: trimmed,
        scenario,
        source: 'llm',
        model: apiConfig.model,
        usage: resp.usage,
        result: resp.result,
      });

      showToast(
        'success',
        `诊断完成 · ${resp.result.score} 分`,
        `${apiConfig.model} · ${(resp.usage.latencyMs ?? 0) / 1000}s`,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg === 'MISSING_API_KEY') {
        setSettingsOpen(true);
        return;
      }
      if (msg === '诊断已取消。') {
        showToast('info', '已取消诊断请求');
        return;
      }
      showToast('error', 'API 诊断失败', msg);
    } finally {
      if (abortRef.current === controller) {
        setIsLoading(false);
        abortRef.current = null;
      }
    }
  }, [apiConfig, input, scenario, recordHistory, showToast]);

  const handleRunPrimary = useCallback(() => {
    if (engineMode === 'native') {
      handleDiagnoseLocal();
    } else {
      void handleDiagnoseLLM();
    }
  }, [engineMode, handleDiagnoseLocal, handleDiagnoseLLM]);

  const handleApplyAllFixes = useCallback(() => {
    const before = input.trim();
    if (!before) return;
    const { text: fixed, appliedCount } = fixAllHints(before, scenario);
    if (appliedCount === 0 || fixed === before) {
      showToast('info', '没有可自动修复的本地项');
      return;
    }

    const afterDiag = runLocalDiagnosis(fixed, scenario);
    const strictRef = runLocalDiagnosis(before, scenario).optimized_strict;
    const nextResult: DiagnosisResult = {
      score: afterDiag.score,
      summary: `已原地修复 ${appliedCount} 项本地问题，当前评分 ${afterDiag.score} 分；Diff 视图展示修改前后对比。`,
      issues: afterDiag.issues,
      optimized_concise: fixed,
      optimized_strict: strictRef,
    };

    setActiveExampleId(null);
    setAnalyzedInput(before);
    setInput(fixed);
    setResult(nextResult);
    setResultSource('local');
    setResultModel(undefined);
    setResultUsage({ latencyMs: 0 });
    setHighlightedQuote(null);

    recordHistory({
      input: before,
      scenario,
      source: 'local',
      usage: { latencyMs: 0 },
      result: nextResult,
    });

    showToast('success', `已修复 ${appliedCount} 项 · 当前 ${afterDiag.score} 分`, 'Diff 视图已保留修复前原文对比。');
  }, [input, scenario, recordHistory, showToast]);

  const handleApplySingleHintFix = useCallback(
    (hint: LocalHint) => {
      const before = input.trim();
      if (!before) return;
      const fixed = applyHintFix(input, scenario, hint);
      if (fixed === input) return;

      const afterDiag = runLocalDiagnosis(fixed, scenario);
      setActiveExampleId(null);
      setAnalyzedInput(before);
      setInput(fixed);
      setResult({
        ...afterDiag,
        optimized_concise: fixed,
        summary: `已应用「${hint.label}」修复，当前评分 ${afterDiag.score} 分。`,
      });
      setResultSource('local');
      setResultModel(undefined);
      setHighlightedQuote(null);
      showToast('success', `已修复「${hint.label}」`, `当前实时评分 ${afterDiag.score} 分`);
    },
    [input, scenario, showToast],
  );

  const handleFixIssue = useCallback(
    (issue: PromptIssue) => {
      const before = input.trim();
      if (!before) return;
      const fixed = applyIssueFix(input, scenario, issue);
      if (fixed === input) {
        showToast('info', '该条目需结合语义手动调整，或切换网页 AI / BYOK 处理');
        return;
      }

      const afterDiag = runLocalDiagnosis(fixed, scenario);
      setActiveExampleId(null);
      setAnalyzedInput(before);
      setInput(fixed);
      setResult({
        ...afterDiag,
        optimized_concise: fixed,
        summary: `已应用修复，当前评分 ${afterDiag.score} 分；Diff 视图保留修改前原文。`,
      });
      setResultSource('local');
      setResultModel(undefined);
      setHighlightedQuote(null);
      showToast('success', '已应用单项修复', `当前实时评分 ${afterDiag.score} 分`);
    },
    [input, scenario, showToast],
  );

  const handleToggleConstraintChip = useCallback(
    (chip: ConstraintChip) => {
      const next = toggleConstraintChip(input, chip);
      setInput(next);
      setActiveExampleId(null);
    },
    [input],
  );

  const handleCopyMetaPrompt = useCallback(async () => {
    const trimmed = input.trim();
    if (!trimmed) return;
    const bundle = buildMetaPromptBundle(trimmed, scenario);
    try {
      await navigator.clipboard.writeText(bundle);
      showToast(
        'success',
        '已复制诊改指令包',
        '直接粘贴到 ChatGPT / DeepSeek / Claude / Gemini 网页版即可免 Key 获取深度重构。',
      );
    } catch {
      showToast('error', '复制失败', '浏览器未授予剪贴板权限。');
    }
  }, [input, scenario, showToast]);

  const handleCancel = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const handleSaveConfig = useCallback(
    (next: ApiConfig) => {
      setApiConfig(next);
      saveApiConfig(next);
      const ready =
        Boolean(next.baseUrl.trim()) &&
        Boolean(next.model.trim()) &&
        (!requiresApiKey(next) || Boolean(next.apiKey.trim()));
      if (ready) {
        setEngineMode('byok');
      }
      showToast('success', 'API 配置已保存到本地浏览器', `${next.model} · ${next.baseUrl}`);
    },
    [showToast],
  );

  const handleSaveProfiles = useCallback((next: ApiProfile[]) => {
    setProfiles(next);
    saveApiProfiles(next);
  }, []);

  const handleRestoreHistory = useCallback((item: HistoryItem) => {
    setInput(item.input);
    setAnalyzedInput(item.input);
    setScenario(item.scenario);
    setActiveExampleId(null);
    setResult(item.result);
    setResultSource(item.source);
    setResultModel(item.model);
    setResultUsage(item.usage);
    setHighlightedQuote(null);
  }, []);

  const handleDeleteHistory = useCallback((id: string) => {
    setHistory((prev) => {
      const next = prev.filter((h) => h.id !== id);
      saveHistory(next);
      return next;
    });
  }, []);

  const handleClearHistory = useCallback(() => {
    setHistory([]);
    saveHistory([]);
    showToast('info', '已清空历史记录');
  }, [showToast]);

  const handleApplyToInput = useCallback(
    (text: string) => {
      setInput(text);
      setActiveExampleId(null);
      showToast('info', '已回填至输入框', '可再次诊断验证评分变化。');
    },
    [showToast],
  );

  const handleAdoptCompare = useCallback(
    (adopted: DiagnosisResult, model: string, source: 'llm' | 'local') => {
      const trimmed = input.trim();
      setActiveExampleId(null);
      setAnalyzedInput(trimmed);
      setResult(adopted);
      setResultSource(source);
      setResultModel(source === 'llm' ? model : undefined);
      setResultUsage(undefined);
      recordHistory({
        input: trimmed,
        scenario,
        source,
        model: source === 'llm' ? model : undefined,
        result: adopted,
      });
      showToast('success', `已采用 ${model} 的诊断结果`);
    },
    [input, scenario, recordHistory, showToast],
  );

  return (
    <div className="min-h-screen bg-surface-0 bg-dot-grid text-ink-primary flex flex-col">
      <Header
        activeExampleId={activeExampleId}
        onSelectExample={handleSelectExample}
        hasApiReady={hasApiReady}
        activeModel={apiConfig.model}
        historyCount={history.length}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        onOpenHistory={() => setHistoryOpen(true)}
        onOpenCompare={() => setCompareOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <main className="mx-auto w-full max-w-[1480px] flex-1 px-4 py-5 sm:px-6">
        {/* Subtle tagline strip */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
          <p>
            像 <code className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[11px] text-ink-primary">ESLint</code> 一样诊断 AI 提示词：原生免 Key 交互修复，或自接 API Key 深度重构。
          </p>
          <span className="font-mono text-[11px] text-ink-muted">
            零后端 · 本地存储 · 原生免 Key / BYOK
          </span>
        </div>

        {/* Desktop split pane / mobile stacked */}
        <div className="grid gap-5 lg:grid-cols-12 lg:items-start">
          <div className="lg:col-span-5 lg:sticky lg:top-[72px]">
            <InputPanel
              value={input}
              onChange={handleInputChange}
              scenario={scenario}
              onScenarioChange={setScenario}
              engineMode={engineMode}
              onEngineModeChange={setEngineMode}
              activeExampleId={activeExampleId}
              onSelectExample={handleSelectExample}
              isLoading={isLoading}
              onRunPrimary={handleRunPrimary}
              onApplyAllFixes={handleApplyAllFixes}
              onApplySingleHintFix={handleApplySingleHintFix}
              onToggleConstraintChip={handleToggleConstraintChip}
              onCopyMetaPrompt={() => void handleCopyMetaPrompt()}
              onCancel={handleCancel}
              onClear={handleClear}
              onOpenSettings={() => setSettingsOpen(true)}
              hasApiReady={hasApiReady}
              activeModel={apiConfig.model}
              highlightedQuote={highlightedQuote}
            />
          </div>

          <div className="flex flex-col gap-4 lg:col-span-7">
            <DiagnosisPanel
              result={result}
              source={resultSource}
              model={resultModel}
              usage={resultUsage}
              isLoading={isLoading}
              onQuoteHover={setHighlightedQuote}
              onFixIssue={handleFixIssue}
              onFixAll={handleApplyAllFixes}
              fixableCount={fixableCount}
            />
            <OutputPanel
              originalInput={analyzedInput}
              scenario={scenario}
              source={resultSource}
              model={resultModel}
              result={result}
              onApplyToInput={handleApplyToInput}
              onCopyMetaPrompt={() => void handleCopyMetaPrompt()}
              onNotify={(title, detail) => showToast('success', title, detail)}
            />
          </div>
        </div>
      </main>

      <footer className="border-t border-line-subtle bg-surface-1/60 py-3.5 text-center font-mono text-[11px] text-ink-muted">
        PromptLint · Pure Frontend Static Prompt Linter · MIT License
      </footer>

      <SettingsModal
        open={settingsOpen}
        config={apiConfig}
        profiles={profiles}
        onClose={() => setSettingsOpen(false)}
        onSaveConfig={handleSaveConfig}
        onSaveProfiles={handleSaveProfiles}
      />

      <HistoryDrawer
        open={historyOpen}
        items={history}
        onClose={() => setHistoryOpen(false)}
        onSelect={handleRestoreHistory}
        onDelete={handleDeleteHistory}
        onClearAll={handleClearHistory}
      />

      <CompareModal
        open={compareOpen}
        prompt={input}
        scenario={scenario}
        currentConfig={apiConfig}
        profiles={profiles}
        onClose={() => setCompareOpen(false)}
        onOpenSettings={() => setSettingsOpen(true)}
        onAdoptResult={handleAdoptCompare}
      />

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
