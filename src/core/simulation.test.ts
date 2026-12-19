import { describe, expect, it } from 'vitest';
import { cleanAllSlop, runLocalClean } from './cleaner';
import { computeDiffMetrics } from './diff';
import { EXAMPLE_SAMPLES } from './examples';
import { parseCleanJson } from './llm';
import { DEFAULT_CLEAN_OPTIONS, type CleanOptions } from './types';

const BANNED_PROMPT_TOKENS = [
  '任务：',
  '任务目标：',
  '约束：',
  '约束条件：',
  '输出格式：',
  'Task:',
  'Constraints:',
  'Output Format:',
  '{{',
  '}}',
];

const BULLET_LINE = /^\s*(?:[-*•]|\d+[.)、])\s+/;

function countBulletLines(text: string): number {
  return text.split(/\r?\n/).filter((l) => BULLET_LINE.test(l)).length;
}

describe('SlopClean red-lines: strictly for human readers', () => {
  it('never injects prompt-engineering scaffolding or turns prose into bullets', () => {
    for (const ex of EXAMPLE_SAMPLES) {
      for (const locale of ['zh', 'en'] as const) {
        const input = ex.input[locale];
        const staticRes = ex.result[locale];
        const localRes = runLocalClean(input, ex.mode, locale, {
          ...DEFAULT_CLEAN_OPTIONS,
          mergeToProse: ex.id === 'chatty-reply',
        });

        for (const output of [
          staticRes.optimized_clean,
          staticRes.optimized_light,
          localRes.optimized_clean,
          localRes.optimized_light,
        ]) {
          for (const banned of BANNED_PROMPT_TOKENS) {
            expect(output, `${ex.id}-${locale} leaked ${banned}`).not.toContain(banned);
          }
          expect(
            countBulletLines(output),
            `${ex.id}-${locale} increased bullet count`,
          ).toBeLessThanOrEqual(countBulletLines(input));
        }
      }
    }
  });

  it('preserves facts, dates, and numbers across all 6 built-in samples', () => {
    for (const ex of EXAMPLE_SAMPLES) {
      for (const locale of ['zh', 'en'] as const) {
        const localRes = runLocalClean(ex.input[locale], ex.mode, locale, DEFAULT_CLEAN_OPTIONS);
        const metrics = computeDiffMetrics(ex.input[locale], localRes.optimized_clean, locale);
        expect(
          metrics.droppedNumbers,
          `${ex.id}-${locale} native dropped numbers`,
        ).toEqual([]);

        const staticMetrics = computeDiffMetrics(ex.input[locale], ex.result[locale].optimized_clean, locale);
        expect(
          staticMetrics.droppedNumbers,
          `${ex.id}-${locale} static dropped numbers`,
        ).toEqual([]);
      }
    }
  });

  it('unwraps chatty-reply bullet lists into smooth single-paragraph prose when enabled', () => {
    const sample = EXAMPLE_SAMPLES.find((e) => e.id === 'chatty-reply')!;
    const opts: CleanOptions = { ...DEFAULT_CLEAN_OPTIONS, mergeToProse: true };

    const zh = runLocalClean(sample.input.zh, 'casual', 'zh', opts);
    expect(countBulletLines(zh.optimized_clean)).toBe(0);
    expect(zh.optimized_clean).toContain('7 小时');
    expect(zh.optimized_clean).not.toContain('**');

    const en = runLocalClean(sample.input.en, 'casual', 'en', opts);
    expect(countBulletLines(en.optimized_clean)).toBe(0);
    expect(en.optimized_clean).toContain('7 hours');
    expect(en.optimized_clean).not.toContain('**');
  });
});

describe('real-world messy AI output simulations', () => {
  it('cleans a Chinese AI-drafted product launch memo cleanly without stray artifacts', () => {
    const input =
      '当然可以！下面是一个为您生成的发布通告：\n在当今信息爆炸的时代，我们全新版本正式上线，通过精细化颗粒度管理和深度赋能，帮助中小团队实现降本增效 32%。值得注意的是，此外，这次更新还打通了全链路闭环。总而言之，希望这能帮到您！';
    const res = runLocalClean(input, 'report', 'zh', DEFAULT_CLEAN_OPTIONS);
    expect(res.score).toBeLessThan(35);
    expect(res.optimized_clean).toContain('32%');
    expect(res.optimized_clean).not.toContain('当然可以');
    expect(res.optimized_clean).not.toContain('赋能');
    expect(res.optimized_clean).not.toContain('降本增效');
    expect(res.optimized_clean).not.toContain('希望这能帮到您');
    expect(res.optimized_clean).not.toMatch(/^[，,。！]/);
    expect(res.optimized_clean).not.toContain('，，');
  });

  it('cleans a Chinese chatty reply with 非常好的问题 prefix completely', () => {
    const input =
      '好的！这是一个非常好的问题！下面我为你整理了建议：\n- **早点睡：** 尽量保证 7 小时睡眠。\n希望这些建议对你有帮助！';
    const res = runLocalClean(input, 'casual', 'zh', {
      ...DEFAULT_CLEAN_OPTIONS,
      mergeToProse: true,
    });
    expect(res.optimized_clean).not.toContain('好的！');
    expect(res.optimized_clean).not.toContain('非常好的问题');
    expect(res.optimized_clean).not.toContain('为你整理了');
    expect(res.optimized_clean).not.toContain('希望这些建议');
    expect(res.optimized_clean).toContain('7 小时');
  });

  it('cleans an English ChatGPT reply without breaking capitalization or links', () => {
    const input =
      "Sure! Here's a quick recap: In today's ever-changing landscape, we utilized a robust checklist (see https://example.com/guide?utm=delve) in order to reduce errors by 40%. Moving forward, it is important to note that testing early is pivotal. I hope this helps!";
    const res = runLocalClean(input, 'report', 'en', DEFAULT_CLEAN_OPTIONS);
    expect(res.optimized_clean).toContain('https://example.com/guide?utm=delve');
    expect(res.optimized_clean).toContain('40%');
    expect(res.optimized_clean).not.toMatch(/\butilized\b/i);
    expect(res.optimized_clean).not.toMatch(/\bin order to\b/i);
    expect(res.optimized_clean).not.toMatch(/I hope this helps/i);
    expect(res.optimized_clean).toMatch(/^[A-Z]/);
  });

  it('does not corrupt code snippets containing AI buzzwords', () => {
    const input =
      '我们用新方法赋能搜索。\n```ts\n// leverage robust synergy\nconst delve = () => "in order to";\n```';
    const res = runLocalClean(input, 'article', 'zh', DEFAULT_CLEAN_OPTIONS);
    expect(res.optimized_clean).toContain('帮助搜索');
    expect(res.optimized_clean).toContain('// leverage robust synergy');
    expect(res.optimized_clean).toContain('const delve = () => "in order to";');
  });

  it('handles edge cases: empty, whitespace, ZWSP, CRLF, emoji-only, 10k chars', () => {
    expect(cleanAllSlop('', 'article', 'zh').text).toBe('');
    expect(cleanAllSlop('   \n  ', 'article', 'en').appliedCount).toBe(0);

    const zwsp = '赋能\u200b团\ufeff队\r\n希望这对你有帮助！\r\n';
    const res = runLocalClean(zwsp, 'casual', 'zh', DEFAULT_CLEAN_OPTIONS);
    expect(res.optimized_clean).not.toContain('\u200b');
    expect(res.optimized_clean).not.toContain('\ufeff');
    expect(res.optimized_clean).not.toContain('\r');

    const emojiOnly = '✨🚀💡';
    expect(() => runLocalClean(emojiOnly, 'social', 'zh', DEFAULT_CLEAN_OPTIONS)).not.toThrow();

    const huge = '这是一段普通但很长的真实文章内容。'.repeat(600);
    const start = performance.now();
    const hugeRes = runLocalClean(huge, 'article', 'zh', DEFAULT_CLEAN_OPTIONS);
    expect(performance.now() - start).toBeLessThan(1000);
    expect(hugeRes.optimized_clean.length).toBeGreaterThan(0);
  });

  it('is idempotent on repeated cleanAllSlop runs', () => {
    for (const ex of EXAMPLE_SAMPLES) {
      for (const locale of ['zh', 'en'] as const) {
        const opts: CleanOptions = { ...DEFAULT_CLEAN_OPTIONS, mergeToProse: ex.id === 'chatty-reply' };
        const pass1 = cleanAllSlop(ex.input[locale], ex.mode, locale, opts).text;
        const pass2 = cleanAllSlop(pass1, ex.mode, locale, opts).text;
        expect(pass2, `${ex.id}-${locale} not idempotent`).toBe(pass1);
      }
    }
  });

  it('tolerates messy LLM JSON wrappers including reasoning tags and string scores', () => {
    const raw = `<reasoning>Drafting JSON {not valid}</reasoning>
Here is your result:
\`\`\`json
{
  "score": "78 / 100",
  "summary": "Clearer flow with filler removed.",
  "issues": [
    { "type": "unknown_kind", "quote": "actually", "reason": "Mild filler.", "suggestion": "Cut it." }
  ],
  "optimized_clean": "Ship Friday and share the link.",
  "optimized_light": "Ship Friday, and share the link."
}
\`\`\``;
    const parsed = parseCleanJson(raw);
    expect(parsed.score).toBe(78);
    expect(parsed.issues[0].type).toBe('throat_clearing');
  });
});
