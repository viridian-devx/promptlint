import { detectTextLocale } from './i18n';
import { buildSystemPrompt, buildUserPrompt } from './prompts';
import type {
  AnalysisUsage,
  ApiConfig,
  CleanResult,
  ContentMode,
  IssueType,
  Locale,
  TextIssue,
} from './types';

export interface EndpointPreset {
  id: string;
  name: string;
  baseUrl: string;
  defaultModel: string;
  needsKey: boolean;
}

export const ENDPOINT_PRESETS: EndpointPreset[] = [
  { id: 'deepseek', name: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1', defaultModel: 'deepseek-chat', needsKey: true },
  { id: 'openai', name: 'OpenAI', baseUrl: 'https://api.openai.com/v1', defaultModel: 'gpt-4o-mini', needsKey: true },
  { id: 'gemini', name: 'Gemini', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', defaultModel: 'gemini-2.5-flash', needsKey: true },
  { id: 'openrouter', name: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1', defaultModel: 'openai/gpt-4o-mini', needsKey: true },
  { id: 'siliconflow', name: 'SiliconFlow', baseUrl: 'https://api.siliconflow.cn/v1', defaultModel: 'Qwen/Qwen2.5-72B-Instruct', needsKey: true },
  { id: 'ollama', name: 'Ollama', baseUrl: 'http://localhost:11434/v1', defaultModel: 'qwen2.5:7b', needsKey: false },
];

const VALID_ISSUE_TYPES = new Set<IssueType>([
  'ai_framing',
  'buzzword',
  'throat_clearing',
  'hedging',
  'mechanical_structure',
]);

export function isLocalEndpoint(baseUrl: string): boolean {
  try {
    const parsed = new URL(baseUrl.trim());
    return ['localhost', '127.0.0.1', '0.0.0.0', '[::1]'].includes(parsed.hostname);
  } catch {
    return /^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0|\[\:\:1\])(:\d+)?(\/|$)/i.test(
      baseUrl.trim(),
    );
  }
}

export function normalizeCompletionsUrl(baseUrl: string): string {
  const cleaned = baseUrl.trim().replace(/\/+$/, '');
  if (!cleaned) throw new Error('Base URL is required.');
  return /\/chat\/completions$/i.test(cleaned) ? cleaned : `${cleaned}/chat/completions`;
}

export function requiresApiKey(config: ApiConfig): boolean {
  return !isLocalEndpoint(config.baseUrl);
}

export function extractJsonObject(raw: string): string {
  let text = raw
    .replace(/^\uFEFF/, '')
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/<reasoning>[\s\S]*?<\/reasoning>/gi, '')
    .trim();

  const closedFence = text.match(/```(?:json|JSON)?\s*([\s\S]*?)```/);
  if (closedFence && closedFence[1].trim().startsWith('{')) {
    text = closedFence[1].trim();
  } else {
    text = text.replace(/^```(?:json|JSON)?\s*/, '').trim();
  }

  const start = text.indexOf('{');
  if (start === -1) {
    throw new Error(`No JSON object found in response: ${previewSnippet(raw)}`);
  }

  let depth = 0;
  let inString = false;
  let escaped = false;
  let end = -1;

  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) {
        end = i;
        break;
      }
    }
  }

  if (end === -1) {
    throw new Error(`Incomplete JSON object in response: ${previewSnippet(raw)}`);
  }
  return stripTrailingCommasOutsideStrings(text.slice(start, end + 1));
}

function stripTrailingCommasOutsideStrings(jsonText: string): string {
  let result = '';
  let inString = false;
  let escaped = false;

  for (let i = 0; i < jsonText.length; i++) {
    const ch = jsonText[i];
    if (inString) {
      result += ch;
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') {
      inString = true;
      result += ch;
      continue;
    }
    if (ch === ',') {
      let j = i + 1;
      while (j < jsonText.length && /\s/.test(jsonText[j])) j++;
      if (jsonText[j] === '}' || jsonText[j] === ']') continue;
    }
    result += ch;
  }
  return result;
}

function previewSnippet(text: string): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > 180 ? `${flat.slice(0, 180)}…` : flat || '(empty)';
}

export function parseCleanJson(raw: string): CleanResult {
  const jsonStr = extractJsonObject(raw);
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonStr);
  } catch (err) {
    throw new Error(`JSON parse error (${err instanceof Error ? err.message : String(err)}): ${previewSnippet(raw)}`);
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`Expected JSON object: ${previewSnippet(raw)}`);
  }

  const record = parsed as Record<string, unknown>;
  let rawScore = Number(record.score);
  if (!Number.isFinite(rawScore) && typeof record.score === 'string') {
    const m = record.score.match(/(-?\d+(?:\.\d+)?)/);
    if (m) rawScore = Number(m[1]);
  }
  if (!Number.isFinite(rawScore)) {
    throw new Error(`Missing numeric score field: ${previewSnippet(raw)}`);
  }
  const score = Math.max(0, Math.min(100, Math.round(rawScore)));

  const summary =
    typeof record.summary === 'string' && record.summary.trim()
      ? record.summary.trim()
      : 'Completed human readability review.';

  const rawIssues = Array.isArray(record.issues) ? record.issues : [];
  const issues: TextIssue[] = rawIssues
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      type:
        typeof item.type === 'string' && VALID_ISSUE_TYPES.has(item.type as IssueType)
          ? (item.type as IssueType)
          : 'throat_clearing',
      quote: typeof item.quote === 'string' && item.quote.trim() ? item.quote.trim() : null,
      reason:
        typeof item.reason === 'string' && item.reason.trim()
          ? item.reason.trim()
          : 'Reads padded or synthetic.',
      suggestion:
        typeof item.suggestion === 'string' && item.suggestion.trim()
          ? item.suggestion.trim()
          : 'Tighten into plain phrasing.',
    }));

  const cleanText =
    typeof record.optimized_clean === 'string' ? record.optimized_clean.trim() : '';
  const lightText =
    typeof record.optimized_light === 'string' ? record.optimized_light.trim() : '';

  if (!cleanText || !lightText) {
    throw new Error(`Missing optimized_clean or optimized_light field: ${previewSnippet(raw)}`);
  }

  return {
    score,
    summary,
    issues,
    optimized_clean: cleanText,
    optimized_light: lightText,
  };
}

export interface CleanWithLLMOptions {
  text: string;
  mode: ContentMode;
  config: ApiConfig;
  locale?: Locale;
  signal?: AbortSignal;
  timeoutMs?: number;
}

export interface CleanWithLLMResponse {
  result: CleanResult;
  usage: AnalysisUsage;
  rawContent: string;
}

interface ChatCompletionPayload {
  choices?: Array<{
    message?: {
      content?: string | Array<{ type?: string; text?: string }>;
    };
  }>;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
  };
}

function readMessageContent(payload: ChatCompletionPayload): string {
  const content = payload.choices?.[0]?.message?.content;
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => (typeof part?.text === 'string' ? part.text : ''))
      .join('')
      .trim();
  }
  return '';
}

function createHeaders(config: ApiConfig): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const key = config.apiKey.trim();
  if (key) headers.Authorization = `Bearer ${key}`;
  if (/openrouter\.ai/i.test(config.baseUrl)) headers['X-Title'] = 'SlopClean';
  return headers;
}

function mergeSignals(
  callerSignal: AbortSignal | undefined,
  timeoutMs: number,
): { signal: AbortSignal; cleanup: () => void } {
  const controller = new AbortController();
  const timer = window.setTimeout(() => {
    controller.abort(new DOMException(`Timeout (>${Math.round(timeoutMs / 1000)}s)`, 'TimeoutError'));
  }, timeoutMs);
  const onAbort = () => {
    controller.abort(callerSignal?.reason ?? new DOMException('Cancelled', 'AbortError'));
  };
  if (callerSignal) {
    if (callerSignal.aborted) onAbort();
    else callerSignal.addEventListener('abort', onAbort, { once: true });
  }
  return {
    signal: controller.signal,
    cleanup: () => {
      window.clearTimeout(timer);
      callerSignal?.removeEventListener('abort', onAbort);
    },
  };
}

export async function cleanWithLLM({
  text,
  mode,
  config,
  locale = 'zh',
  signal: callerSignal,
  timeoutMs = 60_000,
}: CleanWithLLMOptions): Promise<CleanWithLLMResponse> {
  const textLocale = detectTextLocale(text, locale);
  const url = normalizeCompletionsUrl(config.baseUrl);
  const model = config.model.trim();
  if (!model) throw new Error('Model name is required.');
  if (requiresApiKey(config) && !config.apiKey.trim()) throw new Error('MISSING_API_KEY');

  const startedAt = performance.now();
  const { signal, cleanup } = mergeSignals(callerSignal, timeoutMs);

  try {
    const baseBody: Record<string, unknown> = {
      model,
      temperature: 0.3,
      messages: [
        { role: 'system', content: buildSystemPrompt(mode, textLocale) },
        { role: 'user', content: buildUserPrompt(text, mode, textLocale) },
      ],
    };

    let response = await fetch(url, {
      method: 'POST',
      headers: createHeaders(config),
      body: JSON.stringify({ ...baseBody, response_format: { type: 'json_object' } }),
      signal,
    });

    if (response.status === 400) {
      const errTxt = await response.clone().text();
      if (/response_format|json_object|unsupported/i.test(errTxt)) {
        response = await fetch(url, {
          method: 'POST',
          headers: createHeaders(config),
          body: JSON.stringify(baseBody),
          signal,
        });
      }
    }

    if (!response.ok) {
      const errBody = await response.text();
      let detail = errBody;
      try {
        const parsed = JSON.parse(errBody) as { error?: { message?: string }; message?: string };
        detail = parsed.error?.message || parsed.message || errBody;
      } catch {
        // plain text
      }
      throw new Error(`HTTP ${response.status}: ${previewSnippet(detail)}`);
    }

    const payload = (await response.json()) as ChatCompletionPayload;
    const rawContent = readMessageContent(payload);
    if (!rawContent) throw new Error('Model returned an empty message.');

    const result = parseCleanJson(rawContent);
    return {
      result,
      rawContent,
      usage: {
        latencyMs: Math.round(performance.now() - startedAt),
        promptTokens: payload.usage?.prompt_tokens,
        completionTokens: payload.usage?.completion_tokens,
        totalTokens: payload.usage?.total_tokens,
      },
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw new Error('CANCELLED');
    if (err instanceof DOMException && err.name === 'TimeoutError') throw new Error(err.message);
    if (err instanceof TypeError && /fetch|network/i.test(err.message)) {
      throw new Error(`Network error (${err.message}). Check Base URL and CORS.`);
    }
    throw err;
  } finally {
    cleanup();
  }
}

export async function testApiConnection(
  config: ApiConfig,
): Promise<{ ok: boolean; latencyMs: number; message: string }> {
  const url = normalizeCompletionsUrl(config.baseUrl);
  const model = config.model.trim();
  if (!model) return { ok: false, latencyMs: 0, message: 'Model name is required.' };
  if (requiresApiKey(config) && !config.apiKey.trim()) {
    return { ok: false, latencyMs: 0, message: 'API key is required for remote endpoints.' };
  }

  const startedAt = performance.now();
  const { signal, cleanup } = mergeSignals(undefined, 15_000);
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: createHeaders(config),
      body: JSON.stringify({
        model,
        max_tokens: 8,
        temperature: 0,
        messages: [{ role: 'user', content: 'ping' }],
      }),
      signal,
    });
    const latencyMs = Math.round(performance.now() - startedAt);
    if (!response.ok) {
      const errText = await response.text();
      return { ok: false, latencyMs, message: `HTTP ${response.status}: ${previewSnippet(errText)}` };
    }
    return { ok: true, latencyMs, message: `Connected (${latencyMs} ms)` };
  } catch (err) {
    return {
      ok: false,
      latencyMs: Math.round(performance.now() - startedAt),
      message: `${err instanceof Error ? err.message : String(err)}`,
    };
  } finally {
    cleanup();
  }
}
