import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CompareModal } from './components/CompareModal';
import { Header } from './components/Header';
import { HistoryDrawer } from './components/HistoryDrawer';
import { InputPanel } from './components/InputPanel';
import { InspectorPanel } from './components/InspectorPanel';
import { SettingsModal } from './components/SettingsModal';
import { Toast, type ToastMessage, type ToastTone } from './components/Toast';
import {
  applySingleSlopFix,
  buildMetaEditBundle,
  canFixIssue,
  cleanAllSlop,
  runLocalClean,
} from './core/cleaner';
import { EXAMPLE_SAMPLES } from './core/examples';
import { UI_COPY } from './core/i18n';
import { cleanWithLLM, requiresApiKey } from './core/llm';
import {
  loadApiConfig,
  loadApiProfiles,
  loadCleanOptions,
  loadEngineMode,
  loadHistory,
  loadLocale,
  loadTheme,
  pushHistory,
  saveApiConfig,
  saveApiProfiles,
  saveCleanOptions,
  saveEngineMode,
  saveHistory,
  saveLocale,
  saveTheme,
} from './core/storage';
import type {
  AnalysisSource,
  AnalysisUsage,
  ApiConfig,
  ApiProfile,
  CleanOptions,
  CleanResult,
  ContentMode,
  EngineMode,
  ExampleSample,
  HistoryItem,
  Locale,
  OutputTab,
  SlopHint,
  TextIssue,
  ThemeMode,
} from './core/types';

const INITIAL_SAMPLE = EXAMPLE_SAMPLES[0];

export default function App() {
  const [locale, setLocale] = useState<Locale>(() => loadLocale());
  const [theme, setTheme] = useState<ThemeMode>(() => loadTheme());
  const [apiConfig, setApiConfig] = useState<ApiConfig>(() => loadApiConfig());
  const [profiles, setProfiles] = useState<ApiProfile[]>(() => loadApiProfiles());
  const [history, setHistory] = useState<HistoryItem[]>(() => loadHistory());
  const [cleanOptions, setCleanOptions] = useState<CleanOptions>(() => loadCleanOptions());

  const initialApiReady =
    Boolean(apiConfig.baseUrl.trim()) &&
    Boolean(apiConfig.model.trim()) &&
    (!requiresApiKey(apiConfig) || Boolean(apiConfig.apiKey.trim()));

  const [engineMode, setEngineMode] = useState<EngineMode>(() =>
    loadEngineMode(initialApiReady ? 'byok' : 'native'),
  );

  const [input, setInput] = useState<string>(() => INITIAL_SAMPLE.input[loadLocale()]);
  const [mode, setMode] = useState<ContentMode>(INITIAL_SAMPLE.mode);
  const [activeExampleId, setActiveExampleId] = useState<string | null>(INITIAL_SAMPLE.id);
  const [result, setResult] = useState<CleanResult | null>(
    () => INITIAL_SAMPLE.result[loadLocale()],
  );
  const [analyzedInput, setAnalyzedInput] = useState<string>(
    () => INITIAL_SAMPLE.input[loadLocale()],
  );
  const [resultSource, setResultSource] = useState<AnalysisSource | null>('example');
  const [resultModel, setResultModel] = useState<string | undefined>(undefined);
  const [resultUsage, setResultUsage] = useState<AnalysisUsage | undefined>(undefined);
  const [inspectorTab, setInspectorTab] = useState<OutputTab>('clean');

  const [isLoading, setIsLoading] = useState(false);
  const [highlightedQuote, setHighlightedQuote] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const t = UI_COPY[locale];

  const hasApiReady =
    Boolean(apiConfig.baseUrl.trim()) &&
    Boolean(apiConfig.model.trim()) &&
    (!requiresApiKey(apiConfig) || Boolean(apiConfig.apiKey.trim()));

  const fixableCount = useMemo(
    () => (result ? result.issues.filter((i) => canFixIssue(i)).length : 0),
    [result],
  );

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    saveTheme(theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = locale === 'en' ? 'en' : 'zh-CN';
    document.title = UI_COPY[locale].docTitle;
    saveLocale(locale);
  }, [locale]);

  useEffect(() => {
    saveEngineMode(engineMode);
  }, [engineMode]);

  useEffect(() => {
    saveCleanOptions(cleanOptions);
  }, [cleanOptions]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const showToast = useCallback((tone: ToastTone, title: string, detail?: string) => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToast({ id: Date.now(), tone, title, detail });
    toastTimerRef.current = window.setTimeout(
      () => setToast(null),
      tone === 'error' ? 7500 : 3000,
    );
  }, []);

  const handleToggleLocale = useCallback(() => {
    setLocale((prev) => {
      const next: Locale = prev === 'zh' ? 'en' : 'zh';
      if (activeExampleId) {
        const ex = EXAMPLE_SAMPLES.find((e) => e.id === activeExampleId);
        if (ex) {
          setInput(ex.input[next]);
          setAnalyzedInput(ex.input[next]);
          setResult(ex.result[next]);
        }
      }
      return next;
    });
  }, [activeExampleId]);

  const handleSelectExample = useCallback(
    (sample: ExampleSample) => {
      abortRef.current?.abort();
      setIsLoading(false);
      setInput(sample.input[locale]);
      setAnalyzedInput(sample.input[locale]);
      setMode(sample.mode);
      setActiveExampleId(sample.id);
      setResult(sample.result[locale]);
      setResultSource('example');
      setResultModel(undefined);
      setResultUsage(undefined);
      setHighlightedQuote(null);
      setInspectorTab('clean');
    },
    [locale],
  );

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
    setInspectorTab('issues');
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

  const handleCleanLocal = useCallback(() => {
    const trimmed = input.trim();
    if (!trimmed) return;
    const started = performance.now();
    const localResult = runLocalClean(trimmed, mode, locale, cleanOptions);
    const latencyMs = Math.round(performance.now() - started);

    setActiveExampleId(null);
    setAnalyzedInput(trimmed);
    setResult(localResult);
    setResultSource('local');
    setResultModel(undefined);
    setResultUsage({ latencyMs });
    setHighlightedQuote(null);
    setInspectorTab('clean');

    recordHistory({
      input: trimmed,
      mode,
      source: 'local',
      usage: { latencyMs },
      result: localResult,
    });

    showToast('success', t.toasts.localDone(localResult.score), t.toasts.localDoneDetail);
  }, [input, mode, locale, cleanOptions, recordHistory, showToast, t]);

  const handleCleanLLM = useCallback(async () => {
    const trimmed = input.trim();
    if (!trimmed) return;
    if (requiresApiKey(apiConfig) && !apiConfig.apiKey.trim()) {
      showToast('info', t.toasts.needKey, t.toasts.needKeyDetail);
      setSettingsOpen(true);
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setIsLoading(true);
    setHighlightedQuote(null);

    try {
      const resp = await cleanWithLLM({
        text: trimmed,
        mode,
        config: apiConfig,
        locale,
        signal: controller.signal,
      });

      setActiveExampleId(null);
      setAnalyzedInput(trimmed);
      setResult(resp.result);
      setResultSource('llm');
      setResultModel(apiConfig.model);
      setResultUsage(resp.usage);
      setInspectorTab('clean');

      recordHistory({
        input: trimmed,
        mode,
        source: 'llm',
        model: apiConfig.model,
        usage: resp.usage,
        result: resp.result,
      });

      showToast(
        'success',
        t.toasts.llmDone(resp.result.score),
        `${apiConfig.model} · ${((resp.usage.latencyMs ?? 0) / 1000).toFixed(2)}s`,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg === 'MISSING_API_KEY') {
        setSettingsOpen(true);
        return;
      }
      if (msg === 'CANCELLED') {
        showToast('info', t.toasts.cancelled);
        return;
      }
      showToast('error', t.toasts.llmFailed, msg);
    } finally {
      if (abortRef.current === controller) {
        setIsLoading(false);
        abortRef.current = null;
      }
    }
  }, [apiConfig, input, mode, locale, recordHistory, showToast, t]);

  const handleRunPrimary = useCallback(() => {
    if (engineMode === 'native') handleCleanLocal();
    else void handleCleanLLM();
  }, [engineMode, handleCleanLocal, handleCleanLLM]);

  const handleCleanAll = useCallback(() => {
    const before = input.trim();
    if (!before) return;
    const { text: cleaned, appliedCount } = cleanAllSlop(before, mode, locale, cleanOptions);
    if (appliedCount === 0 || cleaned === before) {
      showToast('info', t.toasts.noFixable);
      return;
    }

    const afterRes = runLocalClean(cleaned, mode, locale, cleanOptions);
    const lightRef = runLocalClean(before, mode, locale, cleanOptions).optimized_light;
    const nextResult: CleanResult = {
      score: afterRes.score,
      summary:
        locale === 'en'
          ? `Cleaned ${appliedCount} tell${appliedCount === 1 ? '' : 's'} — voice score is now ${afterRes.score}/100.`
          : `已清理 ${appliedCount} 处 AI 腔与水词，当前人感分 ${afterRes.score}。`,
      issues: afterRes.issues,
      optimized_clean: cleaned,
      optimized_light: lightRef,
    };

    setActiveExampleId(null);
    setAnalyzedInput(before);
    setInput(cleaned);
    setResult(nextResult);
    setResultSource('local');
    setResultModel(undefined);
    setResultUsage({ latencyMs: 0 });
    setHighlightedQuote(null);
    setInspectorTab('diff');

    recordHistory({
      input: before,
      mode,
      source: 'local',
      usage: { latencyMs: 0 },
      result: nextResult,
    });

    showToast('success', t.toasts.fixedAll(appliedCount, afterRes.score), t.toasts.fixedAllDetail);
  }, [input, mode, locale, cleanOptions, recordHistory, showToast, t]);

  const handleCleanSingleHint = useCallback(
    (hint: SlopHint) => {
      const before = input.trim();
      if (!before) return;
      const cleaned = applySingleSlopFix(input, hint, locale);
      if (cleaned === input) return;

      const afterRes = runLocalClean(cleaned, mode, locale, cleanOptions);
      setActiveExampleId(null);
      setAnalyzedInput(before);
      setInput(cleaned);
      setResult({ ...afterRes, optimized_clean: cleaned });
      setResultSource('local');
      setResultModel(undefined);
      setHighlightedQuote(null);
      showToast('success', t.toasts.fixedOne(hint.label), t.toasts.fixedOneScore(afterRes.score));
    },
    [input, mode, locale, cleanOptions, showToast, t],
  );

  const handleFixIssue = useCallback(
    (issue: TextIssue) => {
      const before = input.trim();
      if (!before) return;
      const cleaned = applySingleSlopFix(
        input,
        { ruleId: issue.ruleId ?? '', quote: issue.quote },
        locale,
      );
      if (cleaned === input) {
        showToast('info', t.toasts.manualFixHint);
        return;
      }

      const afterRes = runLocalClean(cleaned, mode, locale, cleanOptions);
      setActiveExampleId(null);
      setAnalyzedInput(before);
      setInput(cleaned);
      setResult({ ...afterRes, optimized_clean: cleaned });
      setResultSource('local');
      setResultModel(undefined);
      setHighlightedQuote(null);
      showToast(
        'success',
        t.toasts.fixedOne(issue.quote ?? (locale === 'en' ? 'item' : '问题')),
        t.toasts.fixedOneScore(afterRes.score),
      );
    },
    [input, mode, locale, cleanOptions, showToast, t],
  );

  const handleCopyWebAi = useCallback(async () => {
    const trimmed = input.trim();
    if (!trimmed) return;
    const bundle = buildMetaEditBundle(trimmed, mode, locale);
    try {
      await navigator.clipboard.writeText(bundle);
      showToast('success', t.toasts.metaCopied, t.toasts.metaCopiedDetail);
    } catch {
      showToast('error', t.toasts.copyFailed, t.toasts.copyFailedDetail);
    }
  }, [input, mode, locale, showToast, t]);

  const handleSaveConfig = useCallback(
    (next: ApiConfig) => {
      setApiConfig(next);
      saveApiConfig(next);
      const ready =
        Boolean(next.baseUrl.trim()) &&
        Boolean(next.model.trim()) &&
        (!requiresApiKey(next) || Boolean(next.apiKey.trim()));
      if (ready) setEngineMode('byok');
      showToast('success', t.toasts.configSaved, `${next.model} · ${next.baseUrl}`);
    },
    [showToast, t],
  );

  return (
    <div className="flex min-h-screen flex-col text-ink-primary">
      <Header
        locale={locale}
        onToggleLocale={handleToggleLocale}
        activeExampleId={activeExampleId}
        onSelectExample={handleSelectExample}
        hasApiReady={hasApiReady}
        activeModel={apiConfig.model}
        historyCount={history.length}
        theme={theme}
        onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
        onOpenHistory={() => setHistoryOpen(true)}
        onOpenCompare={() => setCompareOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <main className="mx-auto w-full max-w-[1380px] flex-1 px-4 py-6 sm:px-6 sm:py-8">
        <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
          <div className="lg:col-span-5">
            <InputPanel
              locale={locale}
              value={input}
              onChange={handleInputChange}
              mode={mode}
              onModeChange={setMode}
              engineMode={engineMode}
              onEngineModeChange={setEngineMode}
              cleanOptions={cleanOptions}
              onToggleOption={(key) =>
                setCleanOptions((prev) => ({ ...prev, [key]: !prev[key] }))
              }
              isLoading={isLoading}
              onRunPrimary={handleRunPrimary}
              onCleanAll={handleCleanAll}
              onCleanSingleHint={handleCleanSingleHint}
              onCopyWebAi={() => void handleCopyWebAi()}
              onCancel={() => abortRef.current?.abort()}
              onClear={handleClear}
              onOpenSettings={() => setSettingsOpen(true)}
              hasApiReady={hasApiReady}
              activeModel={apiConfig.model}
              highlightedQuote={highlightedQuote}
            />
          </div>

          <div className="lg:col-span-7">
            <InspectorPanel
              locale={locale}
              originalInput={analyzedInput}
              mode={mode}
              source={resultSource}
              model={resultModel}
              usage={resultUsage}
              result={result}
              isLoading={isLoading}
              activeTab={inspectorTab}
              onTabChange={setInspectorTab}
              onQuoteHover={setHighlightedQuote}
              onFixIssue={handleFixIssue}
              onCleanAll={handleCleanAll}
              fixableCount={fixableCount}
              onApplyToInput={(text) => {
                setInput(text);
                setActiveExampleId(null);
                showToast('info', t.toasts.appliedBack, t.toasts.appliedBackDetail);
              }}
              onCopyWebAi={() => void handleCopyWebAi()}
              onNotify={(title, detail) => showToast('success', title, detail)}
            />
          </div>
        </div>
      </main>

      <footer className="py-5 text-center font-mono text-[11px] text-ink-muted">
        {t.footerLeft} · {t.footerRight}
      </footer>

      <SettingsModal
        locale={locale}
        open={settingsOpen}
        config={apiConfig}
        profiles={profiles}
        onClose={() => setSettingsOpen(false)}
        onSaveConfig={handleSaveConfig}
        onSaveProfiles={(next) => {
          setProfiles(next);
          saveApiProfiles(next);
        }}
      />

      <HistoryDrawer
        locale={locale}
        open={historyOpen}
        items={history}
        onClose={() => setHistoryOpen(false)}
        onSelect={(item) => {
          setInput(item.input);
          setAnalyzedInput(item.input);
          setMode(item.mode);
          setActiveExampleId(null);
          setResult(item.result);
          setResultSource(item.source);
          setResultModel(item.model);
          setResultUsage(item.usage);
          setHighlightedQuote(null);
          setInspectorTab('clean');
        }}
        onDelete={(id) => {
          setHistory((prev) => {
            const next = prev.filter((h) => h.id !== id);
            saveHistory(next);
            return next;
          });
        }}
        onClearAll={() => {
          setHistory([]);
          saveHistory([]);
          showToast('info', t.toasts.historyCleared);
        }}
      />

      <CompareModal
        locale={locale}
        open={compareOpen}
        text={input}
        mode={mode}
        cleanOptions={cleanOptions}
        currentConfig={apiConfig}
        profiles={profiles}
        onClose={() => setCompareOpen(false)}
        onOpenSettings={() => setSettingsOpen(true)}
        onAdoptResult={(adopted, model, source) => {
          const trimmed = input.trim();
          setActiveExampleId(null);
          setAnalyzedInput(trimmed);
          setResult(adopted);
          setResultSource(source);
          setResultModel(source === 'llm' ? model : undefined);
          setResultUsage(undefined);
          setInspectorTab('clean');
          recordHistory({
            input: trimmed,
            mode,
            source,
            model: source === 'llm' ? model : undefined,
            result: adopted,
          });
          showToast('success', t.toasts.adopted(model));
        }}
      />

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
