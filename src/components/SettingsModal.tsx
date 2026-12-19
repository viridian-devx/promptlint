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
import {
  ENDPOINT_PRESETS,
  isLocalEndpoint,
  testApiConnection,
} from '../core/llm';
import type { ApiConfig, ApiProfile } from '../core/types';

interface SettingsModalProps {
  open: boolean;
  config: ApiConfig;
  profiles: ApiProfile[];
  onClose: () => void;
  onSaveConfig: (next: ApiConfig) => void;
  onSaveProfiles: (next: ApiProfile[]) => void;
}

export function SettingsModal({
  open,
  config,
  profiles,
  onClose,
  onSaveConfig,
  onSaveProfiles,
}: SettingsModalProps) {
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

  const handleRemoveProfile = (id: string) => {
    onSaveProfiles(profiles.filter((p) => p.id !== id));
  };

  const handleUseProfile = (p: ApiProfile) => {
    setDraft({ baseUrl: p.baseUrl, apiKey: p.apiKey, model: p.model });
    setTestResult(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-line-strong bg-surface-1 shadow-2xl animate-panel-in">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-line-subtle px-5 py-4">
          <div>
            <h2
              id="settings-modal-title"
              className="text-base font-semibold text-ink-primary"
            >
              API 端点配置 (BYOK)
            </h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              兼容 OpenAI Chat Completions 格式（DeepSeek / OpenAI / Gemini / Ollama 等）
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭设置"
            className="rounded-lg p-1.5 text-ink-muted transition hover:bg-surface-2 hover:text-ink-primary"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-4 p-5">
          {/* Quick Presets */}
          <div>
            <label className="mb-2 block text-xs font-medium text-ink-secondary">
              一键填入预设端点
            </label>
            <div className="flex flex-wrap gap-1.5">
              {ENDPOINT_PRESETS.map((preset) => {
                const active = draft.baseUrl.trim() === preset.baseUrl;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    title={preset.note}
                    onClick={() => handleApplyPreset(preset.id)}
                    className={`rounded-md border px-2.5 py-1 text-xs font-medium transition ${
                      active
                        ? 'border-emerald-500/45 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                        : 'border-line-subtle bg-surface-2 text-ink-secondary hover:border-line-strong hover:text-ink-primary'
                    }`}
                  >
                    {preset.name}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Base URL */}
          <div>
            <div className="mb-1 flex items-center justify-between">
              <label
                htmlFor="cfg-base-url"
                className="text-xs font-medium text-ink-secondary"
              >
                Base URL
              </label>
              {isLocal && (
                <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] text-emerald-700 dark:text-emerald-300">
                  本地端点 · 无需 Key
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
              className="w-full rounded-lg border border-line-subtle bg-surface-2/70 px-3 py-2 font-mono text-xs text-ink-primary placeholder:text-ink-muted focus:border-emerald-500/50 focus:outline-none focus:ring-2 focus:ring-emerald-500/15"
            />
          </div>

          {/* API Key */}
          <div>
            <label
              htmlFor="cfg-api-key"
              className="mb-1 block text-xs font-medium text-ink-secondary"
            >
              API Key {isLocal ? '（可选）' : ''}
            </label>
            <div className="relative">
              <input
                id="cfg-api-key"
                type={showKey ? 'text' : 'password'}
                value={draft.apiKey}
                onChange={(e) => setDraft((prev) => ({ ...prev, apiKey: e.target.value }))}
                placeholder={isLocal ? '本地 Ollama 可留空' : 'sk-...'}
                autoComplete="off"
                className="w-full rounded-lg border border-line-subtle bg-surface-2/70 py-2 pl-3 pr-10 font-mono text-xs text-ink-primary placeholder:text-ink-muted focus:border-emerald-500/50 focus:outline-none focus:ring-2 focus:ring-emerald-500/15"
              />
              <button
                type="button"
                onClick={() => setShowKey((v) => !v)}
                aria-label={showKey ? '隐藏 API Key' : '显示 API Key'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-muted transition hover:text-ink-primary"
              >
                {showKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>

          {/* Model */}
          <div>
            <label
              htmlFor="cfg-model"
              className="mb-1 block text-xs font-medium text-ink-secondary"
            >
              Model Name
            </label>
            <input
              id="cfg-model"
              type="text"
              required
              value={draft.model}
              onChange={(e) => setDraft((prev) => ({ ...prev, model: e.target.value }))}
              placeholder="deepseek-chat"
              className="w-full rounded-lg border border-line-subtle bg-surface-2/70 px-3 py-2 font-mono text-xs text-ink-primary placeholder:text-ink-muted focus:border-emerald-500/50 focus:outline-none focus:ring-2 focus:ring-emerald-500/15"
            />
          </div>

          {/* Connection test result */}
          {testResult && (
            <div
              className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-xs ${
                testResult.ok
                  ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                  : 'border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300'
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

          {/* Save as named profile (for multi-model comparison) */}
          <div className="rounded-lg border border-line-subtle bg-surface-2/40 p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-ink-secondary">
                多模型配置档（用于「多模型对比」）
              </span>
              <span className="font-mono text-[10px] text-ink-muted">
                {profiles.length} 个已存
              </span>
            </div>
            <div className="mt-2 flex gap-2">
              <input
                type="text"
                value={profileLabel}
                onChange={(e) => setProfileLabel(e.target.value)}
                placeholder="别名（可选，默认模型名）"
                className="flex-1 rounded-md border border-line-subtle bg-surface-1 px-2.5 py-1.5 text-xs text-ink-primary placeholder:text-ink-muted focus:border-emerald-500/50 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleAddProfile}
                disabled={!draft.baseUrl.trim() || !draft.model.trim()}
                className="inline-flex items-center gap-1 rounded-md border border-line-strong bg-surface-1 px-2.5 py-1.5 text-xs font-medium text-ink-primary transition hover:bg-surface-3 disabled:opacity-40"
              >
                <Plus className="h-3.5 w-3.5" />
                存为配置档
              </button>
            </div>
            {profiles.length > 0 && (
              <div className="mt-2.5 space-y-1.5">
                {profiles.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-2 rounded-md border border-line-subtle bg-surface-1 px-2.5 py-1.5 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => handleUseProfile(p)}
                      className="min-w-0 flex-1 text-left transition hover:text-emerald-500"
                    >
                      <span className="font-medium text-ink-primary">{p.label}</span>
                      <span className="ml-2 font-mono text-[10px] text-ink-muted">
                        {p.model}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveProfile(p.id)}
                      aria-label={`删除 ${p.label}`}
                      className="rounded p-1 text-ink-muted transition hover:bg-rose-500/10 hover:text-rose-500"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Privacy Notice */}
          <div className="flex items-center gap-2 rounded-lg border border-line-subtle bg-surface-2/30 px-3 py-2 text-[11px] text-ink-muted">
            <Lock className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
            API Key 仅保存在当前浏览器 localStorage 中，请求由前端直连目标端点，无任何中转后端。
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={() => void handleTest()}
              disabled={testing}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line-strong bg-surface-2 px-3 text-xs font-medium text-ink-primary transition hover:bg-surface-3 disabled:opacity-50"
            >
              {testing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Wifi className="h-3.5 w-3.5" />
              )}
              测试连接
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="inline-flex h-9 items-center rounded-lg border border-line-subtle px-3.5 text-xs font-medium text-ink-secondary transition hover:bg-surface-2 hover:text-ink-primary"
              >
                取消
              </button>
              <button
                type="submit"
                className="inline-flex h-9 items-center rounded-lg bg-emerald-600 px-4 text-xs font-medium text-white transition hover:bg-emerald-500"
              >
                保存配置
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
