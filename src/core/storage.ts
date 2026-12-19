import {
  DEFAULT_CLEAN_OPTIONS,
  type ApiConfig,
  type ApiProfile,
  type CleanOptions,
  type EngineMode,
  type HistoryItem,
  type Locale,
  type ThemeMode,
} from './types';

const KEYS = {
  apiConfig: 'slopclean.api_config.v1',
  apiProfiles: 'slopclean.api_profiles.v1',
  history: 'slopclean.history.v1',
  theme: 'slopclean.theme.v1',
  engineMode: 'slopclean.engine_mode.v1',
  locale: 'slopclean.locale.v1',
  options: 'slopclean.options.v1',
} as const;

export const MAX_HISTORY_ITEMS = 10;

export const DEFAULT_API_CONFIG: ApiConfig = {
  baseUrl: 'https://api.deepseek.com/v1',
  apiKey: '',
  model: 'deepseek-chat',
};

function safeRead<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWrite<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage errors
  }
}

export function loadApiConfig(): ApiConfig {
  const stored = safeRead<Partial<ApiConfig>>(KEYS.apiConfig, {});
  return {
    baseUrl:
      typeof stored.baseUrl === 'string' && stored.baseUrl.trim()
        ? stored.baseUrl
        : DEFAULT_API_CONFIG.baseUrl,
    apiKey: typeof stored.apiKey === 'string' ? stored.apiKey : '',
    model:
      typeof stored.model === 'string' && stored.model.trim()
        ? stored.model
        : DEFAULT_API_CONFIG.model,
  };
}

export function saveApiConfig(config: ApiConfig): void {
  safeWrite(KEYS.apiConfig, {
    baseUrl: config.baseUrl.trim(),
    apiKey: config.apiKey.trim(),
    model: config.model.trim(),
  });
}

export function loadApiProfiles(): ApiProfile[] {
  const profiles = safeRead<ApiProfile[]>(KEYS.apiProfiles, []);
  return Array.isArray(profiles) ? profiles : [];
}

export function saveApiProfiles(profiles: ApiProfile[]): void {
  safeWrite(KEYS.apiProfiles, profiles);
}

export function loadHistory(): HistoryItem[] {
  const items = safeRead<HistoryItem[]>(KEYS.history, []);
  return Array.isArray(items) ? items.slice(0, MAX_HISTORY_ITEMS) : [];
}

export function saveHistory(items: HistoryItem[]): void {
  safeWrite(KEYS.history, items.slice(0, MAX_HISTORY_ITEMS));
}

export function pushHistory(existing: HistoryItem[], item: HistoryItem): HistoryItem[] {
  const filtered = existing.filter(
    (entry) =>
      !(
        entry.input.trim() === item.input.trim() &&
        entry.mode === item.mode &&
        entry.source === item.source &&
        entry.model === item.model
      ),
  );
  const next = [item, ...filtered].slice(0, MAX_HISTORY_ITEMS);
  saveHistory(next);
  return next;
}

export function loadTheme(): ThemeMode {
  try {
    return window.localStorage.getItem(KEYS.theme) === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

export function saveTheme(theme: ThemeMode): void {
  try {
    window.localStorage.setItem(KEYS.theme, theme);
  } catch {
    // ignore
  }
}

export function loadEngineMode(fallback: EngineMode): EngineMode {
  try {
    const raw = window.localStorage.getItem(KEYS.engineMode);
    return raw === 'native' || raw === 'byok' ? raw : fallback;
  } catch {
    return fallback;
  }
}

export function saveEngineMode(mode: EngineMode): void {
  try {
    window.localStorage.setItem(KEYS.engineMode, mode);
  } catch {
    // ignore
  }
}

export function loadLocale(): Locale {
  try {
    const raw = window.localStorage.getItem(KEYS.locale);
    return raw === 'en' || raw === 'zh' ? raw : 'zh';
  } catch {
    return 'zh';
  }
}

export function saveLocale(locale: Locale): void {
  try {
    window.localStorage.setItem(KEYS.locale, locale);
  } catch {
    // ignore
  }
}

export function loadCleanOptions(): CleanOptions {
  const stored = safeRead<Partial<CleanOptions>>(KEYS.options, {});
  return { ...DEFAULT_CLEAN_OPTIONS, ...stored };
}

export function saveCleanOptions(options: CleanOptions): void {
  safeWrite(KEYS.options, options);
}
