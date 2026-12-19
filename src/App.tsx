import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CompareModal } from './components/CompareModal';
import { Header } from './components/Header';
import { HistoryDrawer } from './components/HistoryDrawer';
import { InputPanel } from './components/InputPanel';
import { InspectorPanel } from './components/InspectorPanel';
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
import { UI_COPY } from './core/i18n';
import { diagnoseWithLLM, requiresApiKey } from './core/llm';
import { runLocalDiagnosis } from './core/localAnalyzer';
import {
  loadApiConfig,
  loadApiProfiles,
  loadEngineMode,
  loadHistory,
  loadLocale,
  loadTheme,
  pushHistory,
  saveApiConfig,
  saveApiProfiles,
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
  DiagnosisResult,
  EngineMode,
  ExamplePrompt,
  HistoryItem,
  Locale,
  LocalHint,
  OutputTab,
  PromptIssue,
  Scenario,
  ThemeMode,
} from './core/types';

const INITIAL_EXAMPLE = EXAMPLE_PROMPTS[0];

export default function App() {
  const [locale, setLocale] = useState<Locale>(() => loadLocale());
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

  const [input, setInput] = useState<string>(() => INITIAL_EXAMPLE.input[loadLocale()]);
  const [scenario, setScenario] = useState<Scenario>(INITIAL_EXAMPLE.scenario);
  const [activeExampleId, setActiveExampleId] = useState<string | null>(
    INITIAL_EXAMPLE.id,
  );
  const [result, setResult] = useState<DiagnosisResult | null>(
    () => INITIAL_EXAMPLE.result[loadLocale()],
  );
  const [analyzedInput, setAnalyzedInput] = useState<string>(
    () => INITIAL_EXAMPLE.input[loadLocale()],
  );
  const [resultSource, setResultSource] = useState<AnalysisSource | null>('example');
  const [resultModel, setResultModel] = useState<string | undefined>(undefined);
  const [resultUsage, setResultUsage] = useState<AnalysisUsage | undefined>(undefined);
  const [inspectorTab, setInspectorTab] = useState<OutputTab>('issues');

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
        const ex = EXAMPLE_PROMPTS.find((e) => e.id === activeExampleId);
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
    (example: ExamplePrompt) => {
      abortRef.current?.abort();
      setIsLoading(false);
      setInput(example.input[locale]);
      setAnalyzedInput(example.input[locale]);
      setScenario(example.scenario);
      setActiveExampleId(example.id);
      setResult(example.result[locale]);
      setResultSource('example');
      setResultModel(undefined);
      setResultUsage(undefined);
      setHighlightedQuote(null);
      setInspectorTab('issues');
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

  const handleDiagnoseLocal = useCallback(() => {
    const trimmed = input.trim();
    if (!trimmed) return;
    const started = performance.now();
    const localResult = runLocalDiagnosis(trimmed, scenario, locale);
    const latencyMs = Math.round(performance.now() - started);

    setActiveExampleId(null);
    setAnalyzedInput(trimmed);
    setResult(localResult);
    setResultSource('local');
    setResultModel(undefined);
    setResultUsage({ latencyMs });
    setHighlightedQuote(null);
    setInspectorTab(localResult.issues.length > 0 ? 'issues' : 'concise');

    recordHistory({
      input: trimmed,
      scenario,
      source: 'local',
      usage: { latencyMs },
      result: localResult,
    });

    showToast('success', t.toasts.localDone(localResult.score), t.toasts.localDoneDetail);
  }, [input, scenario, locale, recordHistory, showToast, t]);

  const handleDiagnoseLLM = useCallback(async () => {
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
      const resp = await diagnoseWithLLM({
        prompt: trimmed,
        scenario,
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
      setInspectorTab('concise');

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
        t.toasts.llmDone(resp.result.score),
        `${apiConfig.model} · ${((resp.usage.latencyMs ?? 0) / 1000).toFixed(2)}s`,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg === 'MISSING_API_KEY') {
        setSettingsOpen(true);
        return;
      }
      if (msg === '诊断已取消。') {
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
  }, [apiConfig, input, scenario, locale, recordHistory, showToast, t]);

  const handleRunPrimary = useCallback(() => {
    if (engineMode === 'native') handleDiagnoseLocal();
    else void handleDiagnoseLLM();
  }, [engineMode, handleDiagnoseLocal, handleDiagnoseLLM]);

  const handleApplyAllFixes = useCallback(() => {
    const before = input.trim();
    if (!before) return;
    const { text: fixed, appliedCount } = fixAllHints(before, scenario, locale);
    if (appliedCount === 0 || fixed === before) {
      showToast('info', t.toasts.noFixable);
      return;
    }

    const afterDiag = runLocalDiagnosis(fixed, scenario, locale);
    const strictRef = runLocalDiagnosis(before, scenario, locale).optimized_strict;
    const nextResult: DiagnosisResult = {
      score: afterDiag.score,
      summary:
        locale === 'en'
          ? `Applied ${appliedCount} native fix${appliedCount === 1 ? '' : 'es'} — clarity jumped to ${afterDiag.score}/100.`
          : `已原地修复 ${appliedCount} 项问题，清晰度升至 ${afterDiag.score} 分。`,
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
    setInspectorTab('diff');

    recordHistory({
      input: before,
      scenario,
      source: 'local',
      usage: { latencyMs: 0 },
      result: nextResult,
    });

    showToast(
      'success',
      t.toasts.fixedAll(appliedCount, afterDiag.score),
      t.toasts.fixedAllDetail,
    );
  }, [input, scenario, locale, recordHistory, showToast, t]);

  const handleApplySingleHintFix = useCallback(
    (hint: LocalHint) => {
      const before = input.trim();
      if (!before) return;
      const fixed = applyHintFix(input, scenario, hint, locale);
      if (fixed === input) return;

      const afterDiag = runLocalDiagnosis(fixed, scenario, locale);
      setActiveExampleId(null);
      setAnalyzedInput(before);
      setInput(fixed);
      setResult({ ...afterDiag, optimized_concise: fixed });
      setResultSource('local');
      setResultModel(undefined);
      setHighlightedQuote(null);
      showToast('success', t.toasts.fixedOne(hint.label), t.toasts.fixedOneScore(afterDiag.score));
    },
    [input, scenario, locale, showToast, t],
  );

  const handleFixIssue = useCallback(
    (issue: PromptIssue) => {
      const before = input.trim();
      if (!before) return;
      const fixed = applyIssueFix(input, scenario, issue, locale);
      if (fixed === input) {
        showToast('info', t.toasts.manualFixHint);
        return;
      }

      const afterDiag = runLocalDiagnosis(fixed, scenario, locale);
      setActiveExampleId(null);
      setAnalyzedInput(before);
      setInput(fixed);
      setResult({ ...afterDiag, optimized_concise: fixed });
      setResultSource('local');
      setResultModel(undefined);
      setHighlightedQuote(null);
      showToast(
        'success',
        t.toasts.fixedOne(issue.quote ?? ISSUE_TYPE_LABEL_FALLBACK(locale, issue.type)),
        t.toasts.fixedOneScore(afterDiag.score),
      );
    },
    [input, scenario, locale, showToast, t],
  );

  const handleToggleConstraintChip = useCallback(
    (chip: ConstraintChip) => {
      const next = toggleConstraintChip(input, chip, locale);
      setInput(next);
      setActiveExampleId(null);
    },
    [input, locale],
  );

  const handleCopyMetaPrompt = useCallback(async () => {
    const trimmed = input.trim();
    if (!trimmed) return;
    const bundle = buildMetaPromptBundle(trimmed, scenario, locale);
    try {
      await navigator.clipboard.writeText(bundle);
      showToast('success', t.toasts.metaCopied, t.toasts.metaCopiedDetail);
    } catch {
      showToast('error', t.toasts.copyFailed, t.toasts.copyFailedDetail);
    }
  }, [input, scenario, locale, showToast, t]);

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
              scenario={scenario}
              source={resultSource}
              model={resultModel}
              usage={resultUsage}
              result={result}
              isLoading={isLoading}
              activeTab={inspectorTab}
              onTabChange={setInspectorTab}
              onQuoteHover={setHighlightedQuote}
              onFixIssue={handleFixIssue}
              onFixAll={handleApplyAllFixes}
              fixableCount={fixableCount}
              onApplyToInput={(text) => {
                setInput(text);
                setActiveExampleId(null);
                showToast('info', t.toasts.appliedBack, t.toasts.appliedBackDetail);
              }}
              onCopyMetaPrompt={() => void handleCopyMetaPrompt()}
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
          setScenario(item.scenario);
          setActiveExampleId(null);
          setResult(item.result);
          setResultSource(item.source);
          setResultModel(item.model);
          setResultUsage(item.usage);
          setHighlightedQuote(null);
          setInspectorTab('issues');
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
        prompt={input}
        scenario={scenario}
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
          setInspectorTab('concise');
          recordHistory({
            input: trimmed,
            scenario,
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

function ISSUE_TYPE_LABEL_FALLBACK(locale: Locale, type: PromptIssue['type']): string {
  if (type === 'missing_format') return locale === 'en' ? 'format' : '格式';
  if (type === 'missing_constraint') return locale === 'en' ? 'guardrails' : '约束';
  return locale === 'en' ? 'issue' : '问题';
}
