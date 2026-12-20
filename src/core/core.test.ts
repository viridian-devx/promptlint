import { describe, expect, it } from 'vitest';
import {
  applySingleSlopFix,
  buildMetaEditBundle,
  runLocalClean,
  unwrapBulletsToProse,
} from './cleaner';
import { computeDiff, computeDiffMetrics, formatDeltaPercent } from './diff';
import { EXAMPLE_SAMPLES } from './examples';
import { buildMarkdownReport } from './export';
import { detectTextLocale } from './i18n';
import {
  extractJsonObject,
  isLocalEndpoint,
  normalizeCompletionsUrl,
  parseCleanJson,
  requiresApiKey,
} from './llm';
import { maskProtectedSpans } from './mask';
import { buildSystemPrompt } from './prompts';
import { computeReadability } from './readability';
import { computeHumanScore, runSlopLint } from './rules';
import { countChars, estimateTokens } from './tokens';
import { DEFAULT_CLEAN_OPTIONS } from './types';

describe('detectTextLocale & readability', () => {
  it('detects Chinese and English accurately', () => {
    expect(detectTextLocale('这是一段给人类看的中文专栏文字')).toBe('zh');
    expect(detectTextLocale('This is a calm essay written for human readers.')).toBe('en');
    expect(detectTextLocale('12345', 'en')).toBe('en');
  });

  it('computes reading time and average sentence length', () => {
    expect(computeReadability('', 'zh').readSeconds).toBe(0);
    expect(computeReadability('', 'en').readLabel).toBe('0s');

    const zh = computeReadability('今天天气不错。我们出去散步吧。走了一公里，感觉心情好了很多。', 'zh');
    expect(zh.sentences).toBe(3);
    expect(zh.readSeconds).toBeGreaterThanOrEqual(1);
    expect(zh.readLabel).toContain('秒');

    const enLong = computeReadability('word '.repeat(260), 'en');
    expect(enLong.readLabel).toMatch(/1m/);
  });
});

describe('maskProtectedSpans', () => {
  it('masks fenced code, inline backticks, URLs, and meta-quotes', () => {
    const raw =
      '正文赋能，请看 `leverage` 和 https://example.com/?a=1&delve=true 以及 “这个赋能方案真好”。\n```ts\nconst x = "delve";\n```';
    const masked = maskProtectedSpans(raw);
    expect(masked.length).toBe(raw.length);
    expect(masked).not.toContain('leverage');
    expect(masked).not.toContain('delve=true');
    expect(masked).not.toContain('const x');
    expect(masked).not.toContain('这个赋能方案');
    expect(masked.startsWith('正文赋能')).toBe(true);
  });

  it('masks unclosed trailing code fences safely', () => {
    const raw = '正文有赋能\n```ts\nconst delve = 1;';
    const masked = maskProtectedSpans(raw);
    expect(masked.length).toBe(raw.length);
    expect(masked).toContain('赋能');
    expect(masked).not.toContain('delve');
  });
});

describe('runSlopLint across all 5 categories', () => {
  it('detects all 5 slop types in Chinese', () => {
    const text =
      '好的！这是一个很好的问题！在当今快速发展的时代，我们要以增长为抓手赋能团队，仁者见仁，**核心亮点：** ✨🚀 总而言之，希望这对你有帮助！';
    const hints = runSlopLint(text, 'article', 'zh', DEFAULT_CLEAN_OPTIONS);
    const types = new Set(hints.map((h) => h.type));
    expect(types.has('ai_framing')).toBe(true);
    expect(types.has('buzzword')).toBe(true);
    expect(types.has('throat_clearing')).toBe(true);
    expect(types.has('hedging')).toBe(true);
    expect(types.has('mechanical_structure')).toBe(true);
    expect(computeHumanScore(text, hints)).toBeLessThan(40);
  });

  it('detects all 5 slop types in English', () => {
    const text =
      "Certainly! Here's a draft: In today's fast-paced world, we leverage robust synergy. It's a complex, nuanced topic. **Why it matters:** 🚀 In conclusion, I hope this helps!";
    const hints = runSlopLint(text, 'article', 'en', DEFAULT_CLEAN_OPTIONS);
    const types = new Set(hints.map((h) => h.type));
    expect(types.has('ai_framing')).toBe(true);
    expect(types.has('buzzword')).toBe(true);
    expect(types.has('throat_clearing')).toBe(true);
    expect(types.has('hedging')).toBe(true);
    expect(types.has('mechanical_structure')).toBe(true);
    expect(computeHumanScore(text, hints)).toBeLessThan(40);
  });

  it('flags multi-line bullet stacks in essay/opinion/email modes', () => {
    const bullets = '几点想法：\n- 第一点\n- 第二点\n- 第三点';
    const hints = runSlopLint(bullets, 'article', 'zh', DEFAULT_CLEAN_OPTIONS);
    expect(hints.some((h) => h.ruleId === 'mech-bullet-prose')).toBe(true);
  });

  it('respects CleanOptions toggles', () => {
    const text = '赋能团队。**重点：** ✨';
    const hintsOff = runSlopLint(text, 'article', 'zh', {
      ...DEFAULT_CLEAN_OPTIONS,
      plainWords: false,
      stripFormatting: false,
    });
    expect(hintsOff).toHaveLength(0);
  });
});

describe('cleaner & unwrapBulletsToProse', () => {
  it('unwraps Chinese and English bullet lists into natural paragraphs', () => {
    const zh = '几点建议：\n- 早点睡。\n- 少看手机！\n- 多喝水';
    expect(unwrapBulletsToProse(zh, 'zh')).toBe('几点建议：\n早点睡。少看手机。多喝水。');

    const en = 'Quick tips:\n- Sleep early.\n- Read more!\n- Walk daily';
    expect(unwrapBulletsToProse(en, 'en')).toBe('Quick tips:\nSleep early. Read more. Walk daily.');
  });

  it('applies single slop fixes cleanly', () => {
    const zh = '本季度我们持续赋能团队，效率提升18%。';
    const hints = runSlopLint(zh, 'report', 'zh', DEFAULT_CLEAN_OPTIONS);
    expect(hints.length).toBeGreaterThan(0);
    const fixed = applySingleSlopFix(zh, hints[0], 'zh');
    expect(fixed).toContain('帮助');
    expect(fixed).toContain('18%');
  });

  it('cleans built-in samples shorter and keeps clean prose high-scoring', () => {
    for (const ex of EXAMPLE_SAMPLES) {
      for (const locale of ['zh', 'en'] as const) {
        const res = runLocalClean(ex.input[locale], ex.mode, locale, {
          ...DEFAULT_CLEAN_OPTIONS,
          mergeToProse: ex.id === 'chatty-reply',
        });
        expect(res.score, `${ex.id}-${locale} score`).toBeLessThan(65);
        expect(
          res.optimized_clean.length,
          `${ex.id}-${locale} should shrink`,
        ).toBeLessThan(ex.input[locale].length);
      }
    }

    const cleanZh = '昨天跟老周吃了顿饭，他刚从杭州回来，说今年项目节奏慢了些，但现金流还算稳当。';
    const cleanZhRes = runLocalClean(cleanZh, 'casual', 'zh', DEFAULT_CLEAN_OPTIONS);
    expect(cleanZhRes.score).toBeGreaterThanOrEqual(85);
    expect(cleanZhRes.optimized_clean).toBe(cleanZh);

    const cleanEn = 'Met Sarah for coffee yesterday. Her team shipped the billing rewrite last week, and support tickets dropped by half.';
    const cleanEnRes = runLocalClean(cleanEn, 'casual', 'en', DEFAULT_CLEAN_OPTIONS);
    expect(cleanEnRes.score).toBeGreaterThanOrEqual(85);
    expect(cleanEnRes.optimized_clean).toBe(cleanEn);
  });
});

describe('prompts, diff, tokens, and markdown export', () => {
  it('builds editorial system prompts banning prompt-engineering templates', () => {
    const zhPrompt = buildSystemPrompt('article', 'zh');
    expect(zhPrompt).toContain('SlopClean');
    expect(zhPrompt).toContain('严禁把文章拆成 Bullet points');

    const bundle = buildMetaEditBundle('这是一段有赋能和抓手的文本。', 'report', 'zh');
    expect(bundle).toContain('<draft>');
    expect(bundle).toContain('optimized_clean');
  });

  it('computes diff metrics and warns on dropped key numbers', () => {
    const metrics = computeDiffMetrics(
      '本季度营收增长 18%，成本下降 120万。',
      '本季度营收增长 18%。',
      'zh',
    );
    expect(metrics.charDeltaPct).toBeLessThan(0);
    expect(metrics.droppedNumbers).toContain('120万');
    expect(metrics.droppedNumbers).not.toContain('18%');
    expect(formatDeltaPercent(-35)).toBe('-35%');
    expect(computeDiff('hello world', 'hello human', 'word').length).toBeGreaterThan(0);
    expect(countChars('abc')).toBe(3);
    expect(estimateTokens('测试 token 估算')).toBeGreaterThan(0);
  });

  it('builds bilingual SlopClean markdown reports', () => {
    const sample = EXAMPLE_SAMPLES[0];
    const enMd = buildMarkdownReport({
      input: sample.input.en,
      mode: sample.mode,
      source: 'example',
      locale: 'en',
      result: sample.result.en,
    });
    expect(enMd).toContain('# SlopClean Report');
    expect(enMd).toContain('## Clean Prose');

    const zhMd = buildMarkdownReport({
      input: sample.input.zh,
      mode: sample.mode,
      source: 'local',
      locale: 'zh',
      result: sample.result.zh,
    });
    expect(zhMd).toContain('# SlopClean 去味报告');
    expect(zhMd).toContain('## 去噪正文');
  });
});

describe('llm helpers & JSON parser', () => {
  it('handles local endpoint exemption and completions URL normalization', () => {
    expect(isLocalEndpoint('http://localhost:11434/v1')).toBe(true);
    expect(isLocalEndpoint('https://api.deepseek.com/v1')).toBe(false);
    expect(requiresApiKey({ baseUrl: 'http://127.0.0.1:11434/v1', apiKey: '', model: 'qwen' })).toBe(false);
    expect(normalizeCompletionsUrl('https://api.openai.com/v1/')).toBe(
      'https://api.openai.com/v1/chat/completions',
    );
  });

  it('parses fenced JSON, think blocks, trailing commas, and string scores', () => {
    const raw = `<think>Wait {ignore this}</think>
\`\`\`json
{
  "score": "62/100",
  "summary": "Trimmed filler and framing.",
  "issues": [
    { "type": "buzzword", "quote": "leverage", "reason": "Inflated verb.", "suggestion": "use", },
  ],
  "optimized_clean": "Use the simple tool.",
  "optimized_light": "Use the tool.",
}
\`\`\``;
    const parsed = parseCleanJson(raw);
    expect(parsed.score).toBe(62);
    expect(parsed.issues).toHaveLength(1);
    expect(parsed.optimized_clean).toBe('Use the simple tool.');
    expect(extractJsonObject(raw)).not.toContain('ignore this');
  });

  it('handles null issues and rejects missing required fields', () => {
    const parsed = parseCleanJson(
      '{"score": 88, "summary": "Clean.", "issues": null, "optimized_clean": "A.", "optimized_light": "A."}',
    );
    expect(parsed.issues).toEqual([]);
    expect(() => parseCleanJson('{"score": 50, "summary": "No text"}')).toThrow();
    expect(() => parseCleanJson('```json\n{"score": 50')).toThrow();
  });
});
