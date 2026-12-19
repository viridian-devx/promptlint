import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Plus,
  Trash2,
  Wifi,
  X,
  XCircle,
} from 'lucide-react';
import { UI_COPY } from '../core/i18n';
import {
  ENDPOINT_PRESETS,
  isLocalEndpoint,
  testApiConnection,
} from '../core/llm';
import type { ApiConfig, ApiProfile, Locale } from '../core/types';

interface SettingsModalProps {
  locale: Locale;
  open: boolean;
  config: ApiConfig;
  profiles: ApiProfile[];
  onClose: () => void;
  onSaveConfig: (next: ApiConfig) => void;
  onSaveProfiles: (next: ApiProfile[]) => void;
}

export function SettingsModal({
  locale,
  open,
  config,
  profiles,
  onClose,
  onSaveConfig,
  onSaveProfiles,
}: SettingsModalProps) {
  const t = UI_COPY[locale];
  const [draft, setDraft] = useState<ApiConfig>(config);
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [profileLabel, setProfileLabel] = useState('');

  useEffect(() => {
    if (open) {
      setDraft(config);
      setTestResult(null);
      setProfileLabel('');
    }
  }, [open, config]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const isLocal = isLocalEndpoint(draft.baseUrl);

  const handleApplyPreset = (presetId: string) => {
    const preset = ENDPOINT_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setDraft((prev) => ({
      ...prev,
      baseUrl: preset.baseUrl,
      model: preset.defaultModel,
    }));
    setTestResult(null);
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    const res = await testApiConnection(draft);
    setTestResult({ ok: res.ok, message: res.message });
    setTesting(false);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveConfig({
      baseUrl: draft.baseUrl.trim(),
      apiKey: draft.apiKey.trim(),
      model: draft.model.trim(),
    });
    onClose();
  };

  const handleAddProfile = () => {
    const trimmedModel = draft.model.trim();
    const trimmedBase = draft.baseUrl.trim();
    if (!trimmedBase || !trimmedModel) return;
    const label = profileLabel.trim() || trimmedModel;
    const profile: ApiProfile = {
      id: `prof-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      label,
      baseUrl: trimmedBase,
      apiKey: draft.apiKey.trim(),
      model: trimmedModel,
    };
    onSaveProfiles([...profiles, profile]);
    setProfileLabel('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-line-strong bg-surface-1 shadow-2xl animate-panel-in">
        <div className="flex items-start justify-between border-b border-line-subtle px-5 py-4">
          <div>
            <h2
              id="settings-modal-title"
              className="text-sm font-semibold text-ink-primary"
            >
              {t.settingsHeading}
            </h2>
            <p className="mt-0.5 text-xs text-ink-muted">{t.settingsSub}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.closeCancel}
            className="rounded p-1 text-ink-muted transition hover:bg-surface-2 hover:text-ink-primary"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-4 p-5">
          <div>
            <label className="mb-2 block text-[11px] font-medium text-ink-muted">
              {t.presetsLabel}
            </label>
            <div className="flex flex-wrap gap-1.5">
              {ENDPOINT_PRESETS.map((preset) => {
                const active = draft.baseUrl.trim() === preset.baseUrl;
                const pId = preset.id as keyof typeof t.presetNames;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    title={t.presetNotes[pId]}
                    onClick={() => handleApplyPreset(preset.id)}
                    className={`rounded-md border px-2.5 py-1 text-xs transition ${
                      active
                        ? 'border-ink-primary/35 bg-surface-2 font-medium text-ink-primary'
                        : 'border-line-subtle text-ink-secondary hover:border-line-strong hover:text-ink-primary'
                    }`}
                  >
                    {t.presetNames[pId]}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label
                htmlFor="cfg-base-url"
                className="text-[11px] font-medium text-ink-secondary"
              >
                Base URL
              </label>
              {isLocal && (
                <span className="font-mono text-[10px] text-accent-sage">
                  {t.localNoKeyBadge}
                </span>
              )}
            </div>
            <input
              id="cfg-base-url"
              type="url"
              required
              value={draft.baseUrl}
              onChange={(e) => setDraft((prev) => ({ ...prev, baseUrl: e.target.value }))}
              placeholder="https://api.deepseek.com/v1"
              className="w-full rounded-md border border-line-subtle bg-surface-2/50 px-3 py-2 font-mono text-xs text-ink-primary placeholder:text-ink-muted focus:border-line-strong focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="cfg-api-key"
              className="mb-1 block text-[11px] font-medium text-ink-secondary"
            >
              {isLocal ? t.apiKeyOptional : t.apiKeyLabel}
            </label>
            <div className="relative">
              <input
                id="cfg-api-key"
                type={showKey ? 'text' : 'password'}
                value={draft.apiKey}
                onChange={(e) => setDraft((prev) => ({ ...prev, apiKey: e.target.value }))}
                placeholder={isLocal ? 'ollama' : 'sk-...'}
                autoComplete="off"
                className="w-full rounded-md border border-line-subtle bg-surface-2/50 py-2 pl-3 pr-9 font-mono text-xs text-ink-primary placeholder:text-ink-muted focus:border-line-strong focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowKey((v) => !v)}
                aria-label="Toggle API key visibility"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink-primary"
              >
                {showKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="cfg-model"
              className="mb-1 block text-[11px] font-medium text-ink-secondary"
            >
              {t.modelLabel}
            </label>
            <input
              id="cfg-model"
              type="text"
              required
              value={draft.model}
              onChange={(e) => setDraft((prev) => ({ ...prev, model: e.target.value }))}
              placeholder="deepseek-chat"
              className="w-full rounded-md border border-line-subtle bg-surface-2/50 px-3 py-2 font-mono text-xs text-ink-primary placeholder:text-ink-muted focus:border-line-strong focus:outline-none"
            />
          </div>

          {testResult && (
            <div
              className={`flex items-start gap-2 rounded-md border px-3 py-2 text-xs ${
                testResult.ok
                  ? 'border-accent-sage/30 bg-accent-sage/10 text-accent-sage'
                  : 'border-accent-crimson/30 bg-accent-crimson/10 text-accent-crimson'
              }`}
            >
              {testResult.ok ? (
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              ) : (
                <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              )}
              <span className="break-words font-mono">{testResult.message}</span>
            </div>
          )}

          <div className="border-t border-line-subtle pt-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-ink-secondary">
                {t.profilesTitle}
              </span>
              <span className="font-mono text-[10px] text-ink-muted">
                {t.profilesCount(profiles.length)}
              </span>
            </div>
            <div className="mt-2 flex gap-2">
              <input
                type="text"
                value={profileLabel}
                onChange={(e) => setProfileLabel(e.target.value)}
                placeholder={t.profileAliasPlaceholder}
                className="flex-1 rounded-md border border-line-subtle bg-surface-2/50 px-2.5 py-1.5 text-xs text-ink-primary placeholder:text-ink-muted focus:border-line-strong focus:outline-none"
              />
              <button
                type="button"
                onClick={handleAddProfile}
                disabled={!draft.baseUrl.trim() || !draft.model.trim()}
                className="inline-flex items-center gap-1 rounded-md border border-line-strong px-2.5 py-1.5 text-xs font-medium text-ink-primary transition hover:bg-surface-2 disabled:opacity-40"
              >
                <Plus className="h-3.5 w-3.5" />
                {t.saveProfile}
              </button>
            </div>
            {profiles.length > 0 && (
              <div className="mt-2 divide-y divide-line-subtle rounded-md border border-line-subtle">
                {profiles.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setDraft({ baseUrl: p.baseUrl, apiKey: p.apiKey, model: p.model });
                        setTestResult(null);
                      }}
                      className="min-w-0 flex-1 text-left hover:opacity-80"
                    >
                      <span className="font-medium text-ink-primary">{p.label}</span>
                      <span className="ml-2 font-mono text-[10px] text-ink-muted">
                        {p.model}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onSaveProfiles(profiles.filter((item) => item.id !== p.id))
                      }
                      aria-label={p.label}
                      className="rounded p-1 text-ink-muted hover:text-accent-crimson"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 text-[11px] text-ink-muted">
            <Lock className="h-3 w-3 shrink-0" />
            <span>{t.privacyNote}</span>
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-line-subtle pt-4">
            <button
              type="button"
              onClick={() => void handleTest()}
              disabled={testing}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line-strong px-3 text-xs font-medium text-ink-primary transition hover:bg-surface-2 disabled:opacity-50"
            >
              {testing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Wifi className="h-3.5 w-3.5" />
              )}
              {t.testConn}
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="inline-flex h-8 items-center rounded-md px-3 text-xs text-ink-secondary transition hover:bg-surface-2 hover:text-ink-primary"
              >
                {t.closeCancel}
              </button>
              <button
                type="submit"
                className="inline-flex h-8 items-center rounded-lg bg-brand px-4 text-xs font-medium text-white shadow-brand transition hover:bg-brand-hover"
              >
                {t.saveConfig}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
