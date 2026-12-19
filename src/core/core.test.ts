import { describe, expect, it } from 'vitest';
import { computeDiff, computeDiffMetrics, formatDeltaPercent } from './diff';
import { EXAMPLE_PROMPTS } from './examples';
import { buildMarkdownReport } from './export';
import {
  CONSTRAINT_CHIPS,
  applyIssueFix,
  buildMetaPromptBundle,
  fixAllHints,
  toggleConstraintChip,
} from './fixer';
import { detectPromptLocale } from './i18n';
import {
  extractJsonObject,
  isLocalEndpoint,
  normalizeCompletionsUrl,
  parseDiagnosisJson,
  requiresApiKey,
} from './llm';
import { runLocalDiagnosis } from './localAnalyzer';
import { computeLocalScore, runLocalLint } from './rules';
import { estimateTokens, extractPlaceholders } from './tokens';

describe('bilingual local lint rules', () => {
  it('detects Chinese vague terms, redundant personas, and missing guardrails', () => {
    const prompt =
      '你是一个拥有20年经验的世界顶级工程师，请你扮演一位资深的架构师，请你认真思考，尽量详细一点、大概差不多就行，好好写，最好尽可能专业一点，帮我润色这段话。';
    const hints = runLocalLint(prompt, 'general', 'zh');
    const types = new Set(hints.map((h) => h.type));

    expect(types.has('redundant_fluff')).toBe(true);
    expect(types.has('vague_term')).toBe(true);
    expect(types.has('missing_format')).toBe(true);
    expect(types.has('missing_constraint')).toBe(true);
    expect(hints.some((h) => h.quote?.includes('20年'))).toBe(true);
    expect(hints.some((h) => h.quote === '尽量')).toBe(true);
  });

  it('detects English fluff, hedging, and conflicts accurately', () => {
    const prompt =
      'Hi there! You are a world-class engineer with 15 years of experience. Take a deep breath, keep it short and comprehensive, and maybe make it better.';
    const hints = runLocalLint(prompt, 'coding', 'en');
    const types = new Set(hints.map((h) => h.type));

    expect(types.has('redundant_fluff')).toBe(true);
    expect(types.has('vague_term')).toBe(true);
    expect(types.has('conflict')).toBe(true);
  });

  it('ignores keywords inside fenced code blocks', () => {
    const prompt = [
      'Find the bug and return a minimal diff. Output: 1-line cause + diff. Constraints: do not guess versions.',
      '```ts',
      '// maybe fix this roughly as detailed as possible',
      'const msg = "take a deep breath and thank you";',
      '```',
    ].join('\n');
    const hints = runLocalLint(prompt, 'coding', 'en');
    expect(hints.some((h) => h.quote?.includes('maybe'))).toBe(false);
    expect(hints.some((h) => h.quote?.includes('take a deep breath'))).toBe(false);
  });

  it('scores crisp constrained prompts higher than noisy prompts', () => {
    const noisy = EXAMPLE_PROMPTS[0].input.en;
    const crisp =
      'Rewrite {{copy}} for B2B buyers. Constraints: do not fabricate metrics; skip greetings. Output: headline, subheadline, and CTA in ≤ 60 words.';
    expect(computeLocalScore(crisp, runLocalLint(crisp, 'general', 'en'))).toBeGreaterThan(
      computeLocalScore(noisy, runLocalLint(noisy, 'general', 'en')) + 30,
    );
  });

  it('detects prompt language independently of UI locale', () => {
    expect(detectPromptLocale('Summarize this quarterly earnings report', 'zh')).toBe('en');
    expect(detectPromptLocale('总结这份季度财报材料并列出风险', 'en')).toBe('zh');
  });

  it('detects audience and format conflicts', () => {
    const prompt = 'Use plain text only, output valid JSON schema, and explain for beginners at PhD academic depth.';
    const hints = runLocalLint(prompt, 'general', 'en');
    const ruleIds = new Set(hints.map((h) => h.ruleId));
    expect(ruleIds.has('conflict-format')).toBe(true);
    expect(ruleIds.has('conflict-audience')).toBe(true);
  });
});

describe('LLM URL & fault-tolerant JSON parser', () => {
  it('normalizes OpenAI-compatible endpoints cleanly', () => {
    expect(normalizeCompletionsUrl('https://api.deepseek.com/v1')).toBe(
      'https://api.deepseek.com/v1/chat/completions',
    );
    expect(normalizeCompletionsUrl('https://api.openai.com/v1/')).toBe(
      'https://api.openai.com/v1/chat/completions',
    );
    expect(normalizeCompletionsUrl('https://example.com/v1/chat/completions')).toBe(
      'https://example.com/v1/chat/completions',
    );
  });

  it('exempts local Ollama endpoints from API key requirement', () => {
    expect(isLocalEndpoint('http://localhost:11434/v1')).toBe(true);
    expect(isLocalEndpoint('http://127.0.0.1:8080/v1')).toBe(true);
    expect(isLocalEndpoint('https://api.deepseek.com/v1')).toBe(false);
    expect(
      requiresApiKey({ baseUrl: 'http://localhost:11434/v1', apiKey: '', model: 'qwen2.5:7b' }),
    ).toBe(false);
  });

  it('parses fenced JSON with trailing commas and braces inside strings', () => {
    const raw = `Result:\n\`\`\`json\n{\n  "score": 112,\n  "summary": "Handles {vars} safely",\n  "issues": [\n    { "type": "vague_term", "quote": "maybe", "reason": "Hedge", "suggestion": "Delete", },\n    { "type": "legacy", "quote": null, "reason": "No format", "suggestion": "Add JSON", },\n  ],\n  "optimized_concise": "Return JSON.",\n  "optimized_strict": "Constraints: no fabrication. Output: JSON.",\n}\n\`\`\``;
    const result = parseDiagnosisJson(raw);
    expect(result.score).toBe(100);
    expect(result.summary).toContain('{vars}');
    expect(result.issues).toHaveLength(2);
    expect(result.issues[1].type).toBe('vague_term');
  });

  it('throws readable errors on missing or incomplete JSON', () => {
    expect(() => extractJsonObject('No JSON here')).toThrow(/JSON/);
    expect(() => parseDiagnosisJson('{"score": 50, "summary": "ok", "issues": []}')).toThrow(
      /optimized_concise/,
    );
  });
});

describe('tokens, diff, native compiler v2, fixer, and export', () => {
  it('estimates tokens and detects missing placeholders', () => {
    expect(estimateTokens('')).toBe(0);
    expect(estimateTokens('你好世界 React TypeScript')).toBeGreaterThan(4);
    expect(extractPlaceholders('Rewrite {{copy}} and [paste code]')).toEqual([
      '{{copy}}',
      '[paste code]',
    ]);
    const metrics = computeDiffMetrics('Rewrite {{copy}} in very detailed prose', 'Rewrite this text');
    expect(metrics.charDeltaPct).toBeLessThan(0);
    expect(formatDeltaPercent(metrics.charDeltaPct)).toMatch(/^-\d+%$/);
    expect(metrics.missingPlaceholders).toEqual(['{{copy}}']);
  });

  it('computes word and char diffs', () => {
    expect(computeDiff('hello world', 'hello PromptLint', 'word').some((c) => c.added)).toBe(true);
    expect(computeDiff('你好世界', '你好工具', 'char').some((c) => c.removed)).toBe(true);
  });

  it('runs bilingual native compiler v2 preserving placeholders and intent', () => {
    const zhRes = runLocalDiagnosis(EXAMPLE_PROMPTS[1].input.zh, 'coding', 'zh');
    expect(zhRes.optimized_concise).toContain('[粘贴报错与代码]');
    expect(zhRes.optimized_strict).toContain('unified diff');

    const enRes = runLocalDiagnosis(EXAMPLE_PROMPTS[2].input.en, 'analysis', 'en');
    expect(enRes.optimized_concise).toContain('[not stated]');
    expect(enRes.optimized_strict).toContain('Constraints:');
  });

  it('fixes Chinese & English prompts idempotently with clean merging', () => {
    const ex1Zh = fixAllHints(EXAMPLE_PROMPTS[0].input.zh, 'general', 'zh');
    expect(ex1Zh.text).not.toContain('一下我的');
    expect(ex1Zh.text.split('面向专业读者、禁用空洞形容词').length - 1).toBeLessThanOrEqual(1);
    expect(ex1Zh.text).toContain('分点说明关键依据，改写');
    expect(fixAllHints(ex1Zh.text, 'general', 'zh').appliedCount).toBe(0);

    const ex1En = fixAllHints(EXAMPLE_PROMPTS[0].input.en, 'general', 'en');
    expect(ex1En.text).toContain('Constraints:');
    expect(ex1En.text).toContain('Output:');
    expect(ex1En.text).not.toMatch(/world-class/i);
    expect(ex1En.text).not.toMatch(/Thank you/i);
    expect(
      computeLocalScore(ex1En.text, runLocalLint(ex1En.text, 'general', 'en')),
    ).toBeGreaterThan(80);

    // Regression: never truncate words inside long English persona sentences ("rience.")
    const ex2En = fixAllHints(EXAMPLE_PROMPTS[1].input.en, 'coding', 'en');
    expect(ex2En.text).not.toMatch(/rience/i);
    expect(ex2En.text).not.toMatch(/10 years/i);
    expect(ex2En.text).toContain('[paste error and code]');
    expect(runLocalLint(ex2En.text, 'coding', 'en').some((h) => h.type === 'conflict')).toBe(false);
  });

  it('applies single issue fix, toggles bilingual chips, and builds meta-prompt bundles', () => {
    const fixed = applyIssueFix('Analyze churn drop', 'analysis', {
      type: 'missing_format',
      quote: null,
      reason: 'Missing format',
      suggestion: 'Add table',
      ruleId: 'missing-format-global',
    }, 'en');
    expect(fixed).toContain('Markdown evidence table');

    const chip = CONSTRAINT_CHIPS.find((c) => c.id === 'no-hallucination')!;
    const addedEn = toggleConstraintChip('Summarize {{doc}}', chip, 'en');
    expect(addedEn).toContain('never fabricate');
    expect(toggleConstraintChip(addedEn, chip, 'en')).not.toContain('never fabricate');

    const bundleEn = buildMetaPromptBundle('Fix {{code}}', 'coding', 'en');
    expect(bundleEn).toContain('You are PromptLint');
    expect(bundleEn).toContain('{{code}}');
  });

  it('builds bilingual Markdown reports', () => {
    const enMd = buildMarkdownReport({
      input: 'Raw | pipe',
      scenario: 'analysis',
      source: 'example',
      locale: 'en',
      result: EXAMPLE_PROMPTS[2].result.en,
    });
    expect(enMd).toContain('# PromptLint Report');
    expect(enMd).toContain('Concise Rewrite');

    const zhMd = buildMarkdownReport({
      input: '原始 | 竖线',
      scenario: 'analysis',
      source: 'example',
      locale: 'zh',
      result: EXAMPLE_PROMPTS[2].result.zh,
    });
    expect(zhMd).toContain('# PromptLint 诊断报告');
    expect(zhMd).toContain('精简重构版');
  });
});
