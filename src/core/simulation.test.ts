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

describe('Gemini 12-sample real-world regressions', () => {
  it('avoids false positives on natural Chinese and English controls', () => {
    const zhControl =
      '上周五下午开完会，老陈把我留下来对齐表格里的两处报价误差。其实一共就差了 320 块，主要是物流费按 12 月 1 号的新阶梯算，我顺手把公式拖错了一行。改完天都黑了，他在楼下请我吃了碗牛肉面，聊到下周聚餐的事，我说不是我不想去，而是那天晚上得帮家里搬东西，真没空。';
    const zhRes = runLocalClean(zhControl, 'casual', 'zh', DEFAULT_CLEAN_OPTIONS);
    expect(zhRes.score).toBeGreaterThanOrEqual(95);
    expect(zhRes.issues).toHaveLength(0);
    expect(zhRes.optimized_clean).toBe(zhControl);

    const enControl =
      "I stopped by Maya's shop on Tuesday morning before the rain started. She poured me a cup of robust coffee—dark roast, slightly bitter, the way she always makes it—and pointed out the chipped paint along the window frame. The key problem isn't the $140 for the wood; it's finding a dry Saturday.";
    const enRes = runLocalClean(enControl, 'casual', 'en', DEFAULT_CLEAN_OPTIONS);
    expect(enRes.score).toBeGreaterThanOrEqual(95);
    expect(enRes.issues).toHaveLength(0);
    expect(enRes.optimized_clean).toBe(enControl);
  });

  it('catches modern 2026 corporate slop and preserves paragraph breaks & dates', () => {
    const zhReport =
      '各位同事，大家好。在过去一段充满挑战与机遇的周期里，团队始终保持高度协同，围绕既定目标稳步推进各项核心工作，为下一阶段的持续向好奠定了坚实基础。截至 2026 年 12 月 18 日，Q4 新客注册量达到 14,280 人，环比增长 18.4%，同时核心接口平均响应耗时成功压降至 126ms。接下来，我们将继续以结果为导向，在不断变化的市场环境中寻找确定性，推动整体业务迈上新台阶。';
    const repRes = runLocalClean(zhReport, 'report', 'zh', DEFAULT_CLEAN_OPTIONS);
    expect(repRes.score).toBeLessThan(65);
    expect(repRes.optimized_clean).toContain('14,280');
    expect(repRes.optimized_clean).toContain('18.4%');
    expect(repRes.optimized_clean).toContain('126ms');

    const enEmail =
      "Sure thing! Here is a polite, professional follow-up email you can send to Sarah regarding the overdue invoice:\n\nHi Sarah, I truly hope this message finds you well and that you are having a wonderful and productive week so far. I just wanted to gently circle back and touch base regarding Invoice #4082 for $2,340, which originally reached its due date on December 10. I completely understand how remarkably busy things can get this time of year, so whenever you have a spare moment, I would greatly appreciate a quick update on its current status. Warmest regards, Alex.\n\nLet me know if you'd like me to make this a bit firmer!";
    const mailRes = runLocalClean(enEmail, 'email', 'en', DEFAULT_CLEAN_OPTIONS);
    expect(mailRes.optimized_clean).not.toMatch(/\bThing!/);
    expect(mailRes.optimized_clean).toContain('Invoice #4082');
    expect(mailRes.optimized_clean).toContain('$2,340');
    expect(mailRes.optimized_clean).toContain('Hi Sarah, following up on Invoice #4082');
    expect(mailRes.optimized_clean).toContain('Could you share a quick update on its current status?');

    const zhReply =
      '可以按以下方式处理：\n\n* **保留暂存区改动**：运行 `git reset --soft HEAD~1`。\n* **延伸阅读**：[https://git-scm.com/docs/git-reset](https://git-scm.com/docs/git-reset)。';
    const replyRes = runLocalClean(zhReply, 'casual', 'zh', DEFAULT_CLEAN_OPTIONS);
    expect(replyRes.optimized_clean).toContain('\n\n');
    expect(replyRes.optimized_clean).toContain('`git reset --soft HEAD~1`');
    expect(replyRes.issues.some((i) => i.ruleId === 'mech-bold-label')).toBe(true);
    expect(replyRes.issues.some((i) => i.ruleId === 'mech-bullet-prose')).toBe(true);
  });

  it('cleans Chinese assistant email preamble and dangling 也 cleanly', () => {
    const zhMail =
      '好的，没问题！下面为您起草了一封语气得体、兼顾礼貌与专业感的项目延期沟通邮件，您可以直接复制发送：\n\n尊敬的林总：非常抱歉在这个节点打扰您，也衷心感谢贵方一直以来对我们团队的极大理解与支持。预计将于 12 月 25 日下午 5 点前完成正式提交。由此给您带来的任何潜在不便，我们深表歉意，也期待您的宝贵回复。\n\n如果还需要调整语气（例如更正式或更简洁），请随时告诉我！';
    const res = runLocalClean(zhMail, 'email', 'zh', DEFAULT_CLEAN_OPTIONS);
    expect(res.optimized_clean).toMatch(/^尊敬的林总：衷心感谢/);
    expect(res.optimized_clean).not.toMatch(/也$/);
    expect(res.optimized_clean).not.toContain('请随时告诉我');
    expect(res.optimized_clean).toContain('12 月 25 日下午 5 点');
  });
});

describe('Round 2 edge-case regressions', () => {
  it('protects meta-quotes, code indentation, and URL query params', () => {
    const zhQuoted =
      '老周强调：“我们不要再写什么‘赋能生态’、‘底层逻辑’、‘总而言之’这种虚词了，也别再提‘希望以上信息对你有所帮助’。”接口 P99 延迟从 340ms 降到 112ms。';
    const zhRes = runLocalClean(zhQuoted, 'report', 'zh', DEFAULT_CLEAN_OPTIONS);
    expect(zhRes.issues).toHaveLength(0);
    expect(zhRes.optimized_clean).toBe(zhQuoted);

    const enQuoted =
      `Maya wrote: "Stop writing 'delve into,' 'tapestry,' 'game-changer,' and 'it is important to note' in every draft." She crossed out "In conclusion, I hope this helps" too.`;
    const enRes = runLocalClean(enQuoted, 'report', 'en', DEFAULT_CLEAN_OPTIONS);
    expect(enRes.issues).toHaveLength(0);
    expect(enRes.optimized_clean).toBe(enQuoted);

    const pyCode =
      '好的！下面是我为您优化后的重试逻辑：\n```python\n# 总而言之，这是一个非常重要的容错机制\ndef retry(fn, max_tries=3):\n    for i in range(max_tries):\n        return fn()\n```\n\n**核心要点：** 请结合业务评估。';
    const pyRes = runLocalClean(pyCode, 'casual', 'zh', DEFAULT_CLEAN_OPTIONS);
    expect(pyRes.optimized_clean).toContain('    for i in range(max_tries):');
    expect(pyRes.optimized_clean).toContain('        return fn()');
    expect(pyRes.optimized_clean).toContain('# 总而言之');
  });

  it('avoids polysemy false positives in hardware engineering and legal specs', () => {
    const hwZh =
      '这批货的闭环温控测试做完了，机柜进风口稳定在 21.5℃。张工把散热生态里的两把备用风扇测了一遍，噪音 42dB。电源线的抓手卡扣有点松，得用力按到底。';
    const hwRes = runLocalClean(hwZh, 'report', 'zh', DEFAULT_CLEAN_OPTIONS);
    expect(hwRes.issues).toHaveLength(0);
    expect(hwRes.optimized_clean).toBe(hwZh);

    const legalEn =
      'Section 4.2 takes effect on January 1, 2027. Any contractor billing more than $5,000 in a single calendar month must submit itemized receipts—not lump-sum estimates—within 10 business days of month-end. Furthermore, if the total variance exceeds 15%, send an email to ap@northwind.io.';
    const legalRes = runLocalClean(legalEn, 'report', 'en', DEFAULT_CLEAN_OPTIONS);
    expect(legalRes.issues).toHaveLength(0);
    expect(legalRes.optimized_clean).toBe(legalEn);
  });

  it('cleans customer-service closings without dangling 们 and preserves GFM table pipes', () => {
    const csZh =
      '亲爱的用户，非常理解您此刻焦急的心情！正常情况下，仓库会在 24 小时内安排出库，如有任何进一步需要协助的地方，请随时联系我们，祝您生活愉快！';
    const csRes = runLocalClean(csZh, 'email', 'zh', DEFAULT_CLEAN_OPTIONS);
    expect(csRes.optimized_clean).not.toContain('们');
    expect(csRes.optimized_clean).toContain('24 小时内安排出库');

    const tableEn =
      'Sure, here is the comparison:\n| Service | P95 Latency | Error Rate |\n| --- | --- | --- |\n| auth-api | 48ms | 0.02% |\n| Ultimately, while both services demonstrate solid momentum, traffic needs care. |  |  |';
    const tableRes = runLocalClean(tableEn, 'report', 'en', DEFAULT_CLEAN_OPTIONS);
    expect(tableRes.optimized_clean).toContain('| Service | P95 Latency | Error Rate |');
    expect(tableRes.optimized_clean).toContain('| auth-api | 48ms | 0.02% |');
    expect(tableRes.optimized_clean).toContain('| While both services');
  });

  it('capitalizes new lines after deletions in English social posts', () => {
    const post =
      "Three years ago, I quit.\nBut here's what nobody tells you: failure isn't the opposite of success; it's the quiet architect of growth.\nAgree? Drop your thoughts below!";
    const res = runLocalClean(post, 'social', 'en', DEFAULT_CLEAN_OPTIONS);
    expect(res.optimized_clean).toContain('\nFailure ');
    expect(res.optimized_clean).not.toContain('Drop your thoughts');
  });
});
