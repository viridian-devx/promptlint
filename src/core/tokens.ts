/**
 * Lightweight, CJK-aware token & structural metrics helper.
 * Exact token count depends on the target model tokenizer (o200k_base, DeepSeek, etc.);
 * this gives a consistent client-side estimate without shipping megabyte tokenizer tables.
 */
export function estimateTokens(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;

  // Match CJK ideographs and fullwidth punctuation individually
  const cjkMatches = trimmed.match(/[\u3000-\u303f\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uff00-\uffef]/g);
  const cjkCount = cjkMatches ? cjkMatches.length : 0;

  // Strip CJK chars and estimate remaining Latin / code tokens
  const nonCjk = trimmed.replace(
    /[\u3000-\u303f\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uff00-\uffef]/g,
    ' ',
  );
  const wordsAndSymbols = nonCjk.match(/[A-Za-z0-9_]+|[^\sA-Za-z0-9_]+/g) ?? [];

  let nonCjkTokens = 0;
  for (const seg of wordsAndSymbols) {
    if (/^[A-Za-z0-9_]+$/.test(seg)) {
      nonCjkTokens += Math.max(1, Math.ceil(seg.length / 4));
    } else {
      nonCjkTokens += Math.max(1, Math.ceil(seg.length / 2));
    }
  }

  // Modern tokenizers (o200k / DeepSeek) encode ~0.85–1.15 tokens per common CJK char
  const cjkTokens = Math.ceil(cjkCount * 0.9);
  return cjkTokens + nonCjkTokens;
}

export function countChars(text: string): number {
  return text.length;
}

export function countLines(text: string): number {
  if (!text) return 0;
  return text.split(/\r\n|\r|\n/).length;
}

const PLACEHOLDER_REGEX =
  /(\{\{[^{}\n]{1,40}\}\}|\{[A-Za-z_][A-Za-z0-9_]{0,30}\}|<[A-Za-z_\u4e00-\u9fff][A-Za-z0-9_\-\s\u4e00-\u9fff]{0,20}>|\[(?:粘贴|输入|此处|填入|替换|上传|附上|paste|insert|your)[^\]\n]{0,24}\])/gi;

/**
 * Extracts template placeholders (e.g. {{topic}}, {code}, <input>, [粘贴代码])
 * so PromptLint can verify the optimized output preserves user variables.
 */
export function extractPlaceholders(text: string): string[] {
  const matches = text.match(PLACEHOLDER_REGEX) ?? [];
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const raw of matches) {
    const normalized = raw.trim();
    if (!seen.has(normalized)) {
      seen.add(normalized);
      unique.push(normalized);
    }
  }
  return unique;
}
