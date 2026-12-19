import { useCallback, useEffect, useRef, useState } from 'react';
import { CompareModal } from './components/CompareModal';
import { DiagnosisPanel } from './components/DiagnosisPanel';
import { Header } from './components/Header';
import { HistoryDrawer } from './components/HistoryDrawer';
import { InputPanel } from './components/InputPanel';
import { OutputPanel } from './components/OutputPanel';
import { SettingsModal } from './components/SettingsModal';
import { Toast, type ToastMessage, type ToastTone } from './components/Toast';
import { EXAMPLE_PROMPTS } from './core/examples';
import { diagnoseWithLLM, requiresApiKey } from './core/llm';
import { runLocalDiagnosis } from './core/localAnalyzer';
import {
  loadApiConfig,
  loadApiProfiles,
  loadHistory,
  loadTheme,
  pushHistory,
  saveApiConfig,
  saveApiProfiles,
  saveHistory,
  saveTheme,
} from './core/storage';
import type {
  AnalysisSource,
  AnalysisUsage,
  ApiConfig,
  ApiProfile,
  DiagnosisResult,
  ExamplePrompt,
  HistoryItem,
  Scenario,
  ThemeMode,
} from './core/types';

const INITIAL_EXAMPLE = EXAMPLE_PROMPTS[0];

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(() => loadTheme());
  const [apiConfig, setApiConfig] = useState<ApiConfig>(() => loadApiConfig());
  const [profiles, setProfiles] = useState<ApiProfile[]>(() => loadApiProfiles());
  const [history, setHistory] = useState<HistoryItem[]>(() => loadHistory());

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

    showToast('info', '已完成本地静态规则诊断', '接入 API Key 后可解锁深层语义重构。');
  }, [input, scenario, recordHistory, showToast]);

  const handleDiagnoseLLM = useCallback(async () => {
    const trimmed = input.trim();
    if (!trimmed) return;

    if (requiresApiKey(apiConfig) && !apiConfig.apiKey.trim()) {
      showToast('info', '请先配置 API Key', '支持 OpenAI、DeepSeek、Gemini 兼容端点或免 Key 的本地 Ollama。');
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

  const handleCancel = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const handleSaveConfig = useCallback(
    (next: ApiConfig) => {
      setApiConfig(next);
      saveApiConfig(next);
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
      showToast('info', '已回填至输入框', '可点击「本地快检」或「诊断并重构」验证分数变化。');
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
            像 <code className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[11px] text-ink-primary">ESLint</code> 一样诊断 AI 提示词：挑毛病 → 脱水去噪 → 补全边界约束 → 行内 Diff。
          </p>
          <span className="font-mono text-[11px] text-ink-muted">
            零后端 · 本地存储 · BYOK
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
              activeExampleId={activeExampleId}
              onSelectExample={handleSelectExample}
              isLoading={isLoading}
              onDiagnoseLLM={() => void handleDiagnoseLLM()}
              onDiagnoseLocal={handleDiagnoseLocal}
              onCancel={handleCancel}
              onClear={handleClear}
              hasApiReady={hasApiReady}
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
            />
            <OutputPanel
              originalInput={analyzedInput}
              scenario={scenario}
              source={resultSource}
              model={resultModel}
              result={result}
              onApplyToInput={handleApplyToInput}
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
