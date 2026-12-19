import { detectPromptLocale } from './i18n';
import { buildSystemPrompt, buildUserPrompt } from './prompts';
import type {
  AnalysisUsage,
  ApiConfig,
  DiagnosisResult,
  IssueType,
  Locale,
  PromptIssue,
  Scenario,
} from './types';

export interface EndpointPreset {
  id: string;
  name: string;
  baseUrl: string;
  defaultModel: string;
  needsKey: boolean;
  note: string;
}

export const ENDPOINT_PRESETS: EndpointPreset[] = [
  {
    id: 'deepseek',
    name: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-chat',
    needsKey: true,
    note: '性价比极高，JSON 稳定性好',
  },
  {
    id: 'openai',
    name: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    needsKey: true,
    note: '响应快，结构化输出精准',
  },
  {
    id: 'gemini',
    name: 'Gemini (兼容)',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    defaultModel: 'gemini-2.5-flash',
    needsKey: true,
    note: 'Google AI Studio OpenAI 兼容端点',
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'openai/gpt-4o-mini',
    needsKey: true,
    note: '单 Key 切换多家模型做对比',
  },
  {
    id: 'siliconflow',
    name: '硅基流动',
    baseUrl: 'https://api.siliconflow.cn/v1',
    defaultModel: 'Qwen/Qwen2.5-72B-Instruct',
    needsKey: true,
    note: '国内直连低延迟，模型选择丰富',
  },
  {
    id: 'ollama',
    name: 'Ollama (本地)',
    baseUrl: 'http://localhost:11434/v1',
    defaultModel: 'qwen2.5:7b',
    needsKey: false,
    note: '本地运行，无需 API Key',
  },
];

const VALID_ISSUE_TYPES = new Set<IssueType>([
  'vague_term',
  'redundant_fluff',
  'missing_constraint',
  'missing_format',
  'conflict',
]);

export function isLocalEndpoint(baseUrl: string): boolean {
  try {
    const parsed = new URL(baseUrl.trim());
    return (
      parsed.hostname === 'localhost' ||
      parsed.hostname === '127.0.0.1' ||
      parsed.hostname === '0.0.0.0' ||
      parsed.hostname === '[::1]'
    );
  } catch {
    return /^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0|\[\:\:1\])(:\d+)?(\/|$)/i.test(
      baseUrl.trim(),
    );
  }
}

export function normalizeCompletionsUrl(baseUrl: string): string {
  const cleaned = baseUrl.trim().replace(/\/+$/, '');
  if (!cleaned) {
    throw new Error('Base URL 不能为空，请在 API 设置中填写有效端点。');
  }
  if (/\/chat\/completions$/i.test(cleaned)) {
    return cleaned;
  }
  return `${cleaned}/chat/completions`;
}

export function requiresApiKey(config: ApiConfig): boolean {
  return !isLocalEndpoint(config.baseUrl);
}

/**
 * Fault-tolerant JSON extractor for LLM outputs:
 * 1. Strips UTF-8 BOM & markdown code fences (```json ... ```)
 * 2. Extracts the first balanced top-level `{ ... }` block outside string literals
 * 3. Removes trailing commas before `}` or `]` outside string literals
 */
export function extractJsonObject(raw: string): string {
  let text = raw
    .replace(/^\uFEFF/, '')
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/<reasoning>[\s\S]*?<\/reasoning>/gi, '')
    .trim();

  // Strip fenced code block (closed or unclosed trailing fence)
  const closedFence = text.match(/```(?:json|JSON)?\s*([\s\S]*?)```/);
  if (closedFence && closedFence[1].trim().startsWith('{')) {
    text = closedFence[1].trim();
  } else {
    text = text.replace(/^```(?:json|JSON)?\s*/, '').trim();
  }

  // Locate first balanced top-level object
  const start = text.indexOf('{');
  if (start === -1) {
    throw new Error(`模型返回内容中未找到 JSON 对象。片段：${previewSnippet(raw)}`);
  }

  let depth = 0;
  let inString = false;
  let escaped = false;
  let end = -1;

  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth === 0) {
        end = i;
        break;
      }
    }
  }

  if (end === -1) {
    throw new Error(`JSON 大括号未闭合，可能是模型输出被截断。片段：${previewSnippet(raw)}`);
  }

  const candidate = text.slice(start, end + 1);
  return stripTrailingCommasOutsideStrings(candidate);
}

function stripTrailingCommasOutsideStrings(jsonText: string): string {
  let result = '';
  let inString = false;
  let escaped = false;

  for (let i = 0; i < jsonText.length; i++) {
    const ch = jsonText[i];
    if (inString) {
      result += ch;
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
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
      if (jsonText[j] === '}' || jsonText[j] === ']') {
        continue; // skip trailing comma
      }
    }

    result += ch;
  }

  return result;
}

function previewSnippet(text: string): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > 180 ? `${flat.slice(0, 180)}…` : flat || '(空内容)';
}

function normalizeIssueType(value: unknown): IssueType {
  if (typeof value === 'string' && VALID_ISSUE_TYPES.has(value as IssueType)) {
    return value as IssueType;
  }
  return 'vague_term';
}

export function parseDiagnosisJson(raw: string): DiagnosisResult {
  const jsonStr = extractJsonObject(raw);
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonStr);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(`JSON 解析失败（${msg}）。原始片段：${previewSnippet(raw)}`);
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`JSON 顶层必须是对象。原始片段：${previewSnippet(raw)}`);
  }

  const record = parsed as Record<string, unknown>;
  let rawScore = Number(record.score);
  if (!Number.isFinite(rawScore) && typeof record.score === 'string') {
    const scoreMatch = record.score.match(/(-?\d+(?:\.\d+)?)/);
    if (scoreMatch) rawScore = Number(scoreMatch[1]);
  }
  if (!Number.isFinite(rawScore)) {
    throw new Error(`返回 JSON 缺少有效 numeric score 字段。原始片段：${previewSnippet(raw)}`);
  }
  const score = Math.max(0, Math.min(100, Math.round(rawScore)));

  const summary =
    typeof record.summary === 'string' && record.summary.trim()
      ? record.summary.trim()
      : '已完成提示词结构与清晰度诊断。';

  const rawIssues = Array.isArray(record.issues) ? record.issues : [];
  const issues: PromptIssue[] = rawIssues
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      type: normalizeIssueType(item.type),
      quote: typeof item.quote === 'string' && item.quote.trim() ? item.quote.trim() : null,
      reason:
        typeof item.reason === 'string' && item.reason.trim()
          ? item.reason.trim()
          : '该处表达可进一步收紧。',
      suggestion:
        typeof item.suggestion === 'string' && item.suggestion.trim()
          ? item.suggestion.trim()
          : '替换为明确、可校验的约束条件。',
    }));

  const optimizedConcise =
    typeof record.optimized_concise === 'string' ? record.optimized_concise.trim() : '';
  const optimizedStrict =
    typeof record.optimized_strict === 'string' ? record.optimized_strict.trim() : '';

  if (!optimizedConcise || !optimizedStrict) {
    throw new Error(
      `返回 JSON 缺少 optimized_concise 或 optimized_strict 字段。原始片段：${previewSnippet(raw)}`,
    );
  }

  return {
    score,
    summary,
    issues,
    optimized_concise: optimizedConcise,
    optimized_strict: optimizedStrict,
  };
}

export interface DiagnoseOptions {
  prompt: string;
  scenario: Scenario;
  config: ApiConfig;
  locale?: Locale;
  signal?: AbortSignal;
  timeoutMs?: number;
}

export interface DiagnoseResponse {
  result: DiagnosisResult;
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
  error?: { message?: string };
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
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  const key = config.apiKey.trim();
  if (key) {
    headers.Authorization = `Bearer ${key}`;
  }
  // OpenRouter recommends optional attribution headers, harmless elsewhere? Better only send for OpenRouter.
  if (/openrouter\.ai/i.test(config.baseUrl)) {
    headers['X-Title'] = 'PromptLint';
  }
  return headers;
}

async function sendChatRequest(
  url: string,
  config: ApiConfig,
  body: Record<string, unknown>,
  signal: AbortSignal,
): Promise<Response> {
  return fetch(url, {
    method: 'POST',
    headers: createHeaders(config),
    body: JSON.stringify(body),
    signal,
  });
}

function mergeSignals(
  callerSignal: AbortSignal | undefined,
  timeoutMs: number,
): { signal: AbortSignal; cleanup: () => void } {
  const controller = new AbortController();
  const timer = window.setTimeout(() => {
    controller.abort(new DOMException(`请求超时（>${Math.round(timeoutMs / 1000)}s）`, 'TimeoutError'));
  }, timeoutMs);

  const onCallerAbort = () => {
    controller.abort(callerSignal?.reason ?? new DOMException('已取消诊断请求', 'AbortError'));
  };

  if (callerSignal) {
    if (callerSignal.aborted) {
      onCallerAbort();
    } else {
      callerSignal.addEventListener('abort', onCallerAbort, { once: true });
    }
  }

  return {
    signal: controller.signal,
    cleanup: () => {
      window.clearTimeout(timer);
      callerSignal?.removeEventListener('abort', onCallerAbort);
    },
  };
}

export async function diagnoseWithLLM({
  prompt,
  scenario,
  config,
  locale = 'zh',
  signal: callerSignal,
  timeoutMs = 60_000,
}: DiagnoseOptions): Promise<DiagnoseResponse> {
  const promptLocale = detectPromptLocale(prompt, locale);
  const url = normalizeCompletionsUrl(config.baseUrl);
  const model = config.model.trim();
  if (!model) {
    throw new Error(locale === 'en' ? 'Model name is required.' : 'Model 名称不能为空，请在设置中填写模型 ID。');
  }
  if (requiresApiKey(config) && !config.apiKey.trim()) {
    throw new Error('MISSING_API_KEY');
  }

  const startedAt = performance.now();
  const { signal, cleanup } = mergeSignals(callerSignal, timeoutMs);

  try {
    const baseBody: Record<string, unknown> = {
      model,
      temperature: 0.2,
      messages: [
        { role: 'system', content: buildSystemPrompt(scenario, promptLocale) },
        { role: 'user', content: buildUserPrompt(prompt, scenario, promptLocale) },
      ],
    };

    // First attempt with JSON mode for higher structural reliability
    let response = await sendChatRequest(
      url,
      config,
      { ...baseBody, response_format: { type: 'json_object' } },
      signal,
    );

    // Some OpenAI-compatible relays or local models reject response_format with HTTP 400
    if (response.status === 400) {
      const errorText = await response.clone().text();
      if (/response_format|json_object|unsupported/i.test(errorText)) {
        response = await sendChatRequest(url, config, baseBody, signal);
      }
    }

    if (!response.ok) {
      const errBody = await response.text();
      let detail = errBody;
      try {
        const parsedErr = JSON.parse(errBody) as { error?: { message?: string }; message?: string };
        detail = parsedErr.error?.message || parsedErr.message || errBody;
      } catch {
        // leave plain text detail
      }
      throw new Error(`HTTP ${response.status}：${previewSnippet(detail)}`);
    }

    const payload = (await response.json()) as ChatCompletionPayload;
    const rawContent = readMessageContent(payload);
    if (!rawContent) {
      throw new Error('API 返回成功，但 choices[0].message.content 为空。');
    }

    const result = parseDiagnosisJson(rawContent);
    const latencyMs = Math.round(performance.now() - startedAt);

    return {
      result,
      rawContent,
      usage: {
        latencyMs,
        promptTokens: payload.usage?.prompt_tokens,
        completionTokens: payload.usage?.completion_tokens,
        totalTokens: payload.usage?.total_tokens,
      },
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('诊断已取消。');
    }
    if (err instanceof DOMException && err.name === 'TimeoutError') {
      throw new Error(err.message);
    }
    if (err instanceof TypeError && /fetch|network/i.test(err.message)) {
      throw new Error(
        `网络请求失败（${err.message}）。请检查 Base URL 是否正确、是否允许浏览器跨域 (CORS) 访问。`,
      );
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
  if (!model) {
    return { ok: false, latencyMs: 0, message: '请先填写 Model 名称。' };
  }
  if (requiresApiKey(config) && !config.apiKey.trim()) {
    return { ok: false, latencyMs: 0, message: '远程端点需要填写 API Key。' };
  }

  const startedAt = performance.now();
  const { signal, cleanup } = mergeSignals(undefined, 15_000);
  try {
    const response = await sendChatRequest(
      url,
      config,
      {
        model,
        max_tokens: 8,
        temperature: 0,
        messages: [{ role: 'user', content: 'ping' }],
      },
      signal,
    );
    const latencyMs = Math.round(performance.now() - startedAt);

    if (!response.ok) {
      const errText = await response.text();
      return {
        ok: false,
        latencyMs,
        message: `HTTP ${response.status}：${previewSnippet(errText)}`,
      };
    }

    return { ok: true, latencyMs, message: `连接成功（${latencyMs} ms）` };
  } catch (err) {
    const latencyMs = Math.round(performance.now() - startedAt);
    const msg = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      latencyMs,
      message: `连接失败：${msg}（若为本地 Ollama，请确认已配置 OLLAMA_ORIGINS=*）`,
    };
  } finally {
    cleanup();
  }
}
