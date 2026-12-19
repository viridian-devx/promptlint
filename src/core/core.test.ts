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

describe('local lint rules', () => {
  it('detects all spec vague terms and redundant personas', () => {
    const prompt =
      '你是一个拥有20年经验的世界顶级工程师，请你扮演一位资深的架构师，请你认真思考，尽量详细一点、大概差不多就行，好好写，最好尽可能专业一点，帮我润色这段话。';
    const hints = runLocalLint(prompt, 'general');
    const types = new Set(hints.map((h) => h.type));

    expect(types.has('redundant_fluff')).toBe(true);
    expect(types.has('vague_term')).toBe(true);
    expect(types.has('missing_format')).toBe(true);
    expect(types.has('missing_constraint')).toBe(true);
    expect(hints.some((h) => h.quote?.includes('20年'))).toBe(true);
    expect(hints.some((h) => h.quote === '尽量')).toBe(true);
    expect(hints.some((h) => h.quote === '帮我润色')).toBe(true);
  });

  it('detects logical conflicts between brevity and exhaustiveness', () => {
    const prompt = '不要太长，但尽可能全面给出所有细节和完整代码。';
    const hints = runLocalLint(prompt, 'coding');
    expect(hints.some((h) => h.type === 'conflict')).toBe(true);
  });

  it('scores crisp constrained prompts higher than noisy prompts', () => {
    const noisy = EXAMPLE_PROMPTS[0].input;
    const crisp =
      '将 {{text}} 改写为面向后端工程师的技术摘要。禁止编造未提及的数据，省略客套开场白。输出 3 条 Markdown 列表，每条 ≤ 30 字。';

    const noisyScore = computeLocalScore(noisy, runLocalLint(noisy, 'general'));
    const crispScore = computeLocalScore(crisp, runLocalLint(crisp, 'general'));
    expect(crispScore).toBeGreaterThan(noisyScore + 25);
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
    expect(
      normalizeCompletionsUrl('https://example.com/v1/chat/completions'),
    ).toBe('https://example.com/v1/chat/completions');
  });

  it('exempts local Ollama endpoints from API key requirement', () => {
    expect(isLocalEndpoint('http://localhost:11434/v1')).toBe(true);
    expect(isLocalEndpoint('http://127.0.0.1:8080/v1')).toBe(true);
    expect(isLocalEndpoint('https://api.deepseek.com/v1')).toBe(false);
    expect(
      requiresApiKey({
        baseUrl: 'http://localhost:11434/v1',
        apiKey: '',
        model: 'qwen2.5:7b',
      }),
    ).toBe(false);
  });

  it('parses fenced markdown JSON with trailing commas and braces inside strings', () => {
    const raw = `这是你的诊断结果：
\`\`\`json
{
  "score": 112,
  "summary": "包含花括号 {example} 也不应破坏解析",
  "issues": [
    {
      "type": "vague_term",
      "quote": "尽量",
      "reason": "软性词导致边界不清",
      "suggestion": "改为硬约束",
    },
    {
      "type": "unknown_legacy_type",
      "quote": null,
      "reason": "缺少结构",
      "suggestion": "补充 JSON 格式",
    },
  ],
  "optimized_concise": "输出 JSON 摘要。",
  "optimized_strict": "约束：禁编造。格式：JSON。",
}
\`\`\`
希望能帮到你！`;

    const result = parseDiagnosisJson(raw);
    expect(result.score).toBe(100);
    expect(result.summary).toContain('{example}');
    expect(result.issues).toHaveLength(2);
    expect(result.issues[1].type).toBe('vague_term');
    expect(result.issues[1].quote).toBeNull();
  });

  it('throws readable error when JSON is missing or incomplete', () => {
    expect(() => extractJsonObject('抱歉，我无法处理这个请求')).toThrow(/未找到 JSON/);
    expect(() =>
      parseDiagnosisJson('{"score": 50, "summary": "ok", "issues": []}'),
    ).toThrow(/optimized_concise/);
  });
});

describe('tokens, diff, local analyzer, and export', () => {
  it('estimates CJK + English tokens and detects missing placeholders', () => {
    expect(estimateTokens('')).toBe(0);
    expect(estimateTokens('你好世界 React TypeScript')).toBeGreaterThan(4);
    expect(extractPlaceholders('改写 {{文案}} 和 [粘贴代码]')).toEqual([
      '{{文案}}',
      '[粘贴代码]',
    ]);

    const metrics = computeDiffMetrics('改写 {{文案}} 尽量详细一点', '改写这段内容');
    expect(metrics.charDeltaPct).toBeLessThan(0);
    expect(formatDeltaPercent(metrics.charDeltaPct)).toMatch(/^-\d+%$/);
    expect(metrics.missingPlaceholders).toEqual(['{{文案}}']);
  });

  it('computes word and char diffs', () => {
    const wordDiff = computeDiff('hello world', 'hello PromptLint', 'word');
    const charDiff = computeDiff('你好世界', '你好工具', 'char');
    expect(wordDiff.some((c) => c.added)).toBe(true);
    expect(wordDiff.some((c) => c.removed)).toBe(true);
    expect(charDiff.some((c) => c.added)).toBe(true);
    expect(charDiff.some((c) => c.removed)).toBe(true);
  });

  it('runs deterministic local diagnosis and preserves placeholders', () => {
    const input =
      '你是一个拥有10年经验的世界顶级工程师，帮我详细一点调试 {{snippet}}，谢谢！';
    const res = runLocalDiagnosis(input, 'coding');
    expect(res.score).toBeGreaterThan(0);
    expect(res.score).toBeLessThan(80);
    expect(res.optimized_concise).toContain('{{snippet}}');
    expect(res.optimized_strict).toContain('{{snippet}}');
    expect(res.optimized_concise).not.toContain('10年经验');
  });

  it('builds a clean Markdown report escaping table pipes', () => {
    const md = buildMarkdownReport({
      input: '原始 | 含竖线',
      scenario: 'analysis',
      source: 'example',
      result: EXAMPLE_PROMPTS[2].result,
    });
    expect(md).toContain('# PromptLint 诊断报告');
    expect(md).toContain('精简重构版');
    expect(md).toContain('严谨约束版');
  });
});

describe('native interactive fixer & prompt builder', () => {
  it('fixes all local hints, preserves placeholders, and boosts clarity score', () => {
    const noisy =
      '你好！你是一个拥有15年经验的世界顶级工程师，请你认真思考，尽量详细一点调试 {{snippet}}，谢谢！';
    const beforeScore = computeLocalScore(noisy, runLocalLint(noisy, 'coding'));
    const { text: fixed, appliedCount } = fixAllHints(noisy, 'coding');
    const afterScore = computeLocalScore(fixed, runLocalLint(fixed, 'coding'));

    expect(appliedCount).toBeGreaterThanOrEqual(4);
    expect(fixed).toContain('{{snippet}}');
    expect(fixed).not.toContain('15年经验');
    expect(fixed).not.toContain('世界顶级');
    expect(afterScore).toBeGreaterThan(beforeScore + 30);

    // Running fixAllHints a second time should be idempotent (0 new fixes)
    const secondPass = fixAllHints(fixed, 'coding');
    expect(secondPass.appliedCount).toBe(0);

    // Ensure Chinese example 1 merges adjacent replacements cleanly with zero duplicates or dangling "一下"
    const ex1Fixed = fixAllHints(EXAMPLE_PROMPTS[0].input, 'general').text;
    expect(ex1Fixed).not.toContain('一下我的');
    const occurrences = ex1Fixed.split('面向专业读者、禁用空洞形容词').length - 1;
    expect(occurrences).toBeLessThanOrEqual(1);
    expect(ex1Fixed).toContain('分点说明关键依据，改写');
  });

  it('applies single issue fix for global missing format/constraint', () => {
    const raw = '分析一下这份用户留存曲线下跌原因';
    const afterFormat = applyIssueFix(raw, 'analysis', {
      type: 'missing_format',
      quote: null,
      reason: '缺格式',
      suggestion: '加表格',
      ruleId: 'missing-format-global',
    });
    expect(afterFormat).toContain('Markdown 表格');
  });

  it('toggles constraint chips idempotently and builds web-AI meta-prompt bundle', () => {
    const chip = CONSTRAINT_CHIPS.find((c) => c.id === 'no-hallucination')!;
    const added = toggleConstraintChip('总结 {{doc}}', chip);
    expect(added).toContain('严禁编造');
    const removed = toggleConstraintChip(added, chip);
    expect(removed).not.toContain('严禁编造');

    const bundle = buildMetaPromptBundle('帮我优化 {{doc}}', 'writing');
    expect(bundle).toContain('PromptLint');
    expect(bundle).toContain('{{doc}}');
    expect(bundle).toContain('<raw_prompt>');
  });
});
