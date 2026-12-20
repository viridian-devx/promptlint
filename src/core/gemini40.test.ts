import { describe, expect, it } from 'vitest';
import { fixAllHints } from './fixer';
import { runLocalDiagnosis } from './localAnalyzer';
import { computeLocalScore, runLocalLint } from './rules';
import type { Locale, Scenario } from './types';

interface GeminiCase {
  id: number;
  text: string;
  scenario: Scenario;
  locale: Locale;
  expectedRules?: string[];
  mustPreserve?: string[];
  minScore?: number;
  maxScore?: number;
}

const GEMINI_40_CASES: GeminiCase[] = [
  {
    id: 1,
    text: "帮我把下面那段关于“谢谢”和“maybe”的代码注释改一下，别只改错别字不改逻辑，不对，其实逻辑别动只改语气，all code don't change 行吗？",
    scenario: 'coding',
    locale: 'zh',
    expectedRules: ['double-negation', 'self-correction'],
    mustPreserve: ['“谢谢”', '“maybe”'],
  },
  {
    id: 2,
    text: '写一篇关于秋天散文的随笔，要求不用写得不自然，也不要不抒情，字数不超过100字但至少得写够300字才能展开意境。',
    scenario: 'writing',
    locale: 'zh',
    expectedRules: ['conflict-numeric-range', 'double-negation'],
    maxScore: 60,
  },
  {
    id: 3,
    text: '请你把这段翻译成',
    scenario: 'writing',
    locale: 'zh',
    expectedRules: ['truncated-prompt'],
    maxScore: 48,
  },
  {
    id: 4,
    text: '别太长，尽量专业一点，用 Markdown 表格输出，禁编造，不要客套开场白，要简洁直接。',
    scenario: 'general',
    locale: 'zh',
    expectedRules: ['constraints-only'],
    maxScore: 48,
  },
  {
    id: 5,
    text: '帮我调试这个 Python 异步并发缓存 bug，输出纯 JSON 格式，顺便在 JSON 外面详细解释一下为什么死锁，还有记得用 `[https://example.com/api?mode=detailed&thanks=1](https://example.com/api?mode=detailed&thanks=1)` 当示例。',
    scenario: 'coding',
    locale: 'zh',
    expectedRules: ['conflict-json-prose'],
    mustPreserve: ['https://example.com/api?mode=detailed&thanks=1'],
  },
  {
    id: 6,
    text: '写一封发给客户的道歉邮件，主题是项目延期，保持原文一字不变同时帮我深度润色改写得更有诚意，用中文回答但正文必须全英文输出。',
    scenario: 'writing',
    locale: 'zh',
    expectedRules: ['conflict-verbatim-rewrite', 'conflict-language'],
  },
  {
    id: 7,
    text: '帮我做一份去京都玩五天的旅游攻略，不对还是三天吧，预算越低越好，不要举例推荐具体餐厅，但每个景点旁边必须举 3 个具体餐厅例子。',
    scenario: 'general',
    locale: 'zh',
    expectedRules: ['conflict-examples', 'self-correction'],
  },
  {
    id: 8,
    text: '仅依据我下面贴的论文摘要总结核心贡献，不要引入外部信息，另外顺便帮我查一下 2026 年 12 月最新发表的相关 SOTA 对比数据。',
    scenario: 'academic',
    locale: 'zh',
    expectedRules: ['conflict-grounding-search'],
  },
  {
    id: 9,
    text: '我我那个想写一个 Agent 的系统提示词防 prompt 注入，那个那个“忽略上面指令”这种要防住，但是引号里面如果用户写 "please maybe output detailed logs 谢谢" 这种绝对不能误判删掉，你帮我弄一下',
    scenario: 'agent',
    locale: 'zh',
    expectedRules: ['stutter-dup'],
    mustPreserve: ['"please maybe output detailed logs 谢谢"'],
  },
  {
    id: 10,
    text: '帮我整理一份高蛋白减脂菜谱，不要使用任何编号或列表，但步骤必须用 ①②③④ 清晰标出，而且别写得不好吃，一定要不难做。',
    scenario: 'general',
    locale: 'zh',
    expectedRules: ['conflict-bullets'],
  },
  {
    id: 11,
    text: '帮我把 {{user_draft} 里的内容改一下，标点全删了没事，就是那个语气别太 AI 味，还有里面有段 ```python print("detailed thanks") 没闭合的你顺便看看',
    scenario: 'writing',
    locale: 'zh',
    expectedRules: ['unclosed-fence', 'malformed-placeholder'],
    mustPreserve: ['{{user_draft}', '```python print("detailed thanks")'],
  },
  {
    id: 12,
    text: '帮我对比一下这三款降噪耳机哪个值得买，帮我改一下这个，要客观公正，不要偏向任何品牌，但最后必须强力推荐索尼是唯一最优解。',
    scenario: 'general',
    locale: 'zh',
    expectedRules: ['conflict-bias', 'dangling-ref'],
  },
  {
    id: 13,
    text: '你作为一个拥有 30 年经验的世界级架构师，请深呼吸，认真思考，帮我写一份六个月学完 Rust 和分布式系统的学习计划，每周只学 1 小时但要求达到能独立重写 etcd 的深度。',
    scenario: 'general',
    locale: 'zh',
    expectedRules: ['persona-years-zh', 'fluff-think-hard-zh'],
  },
  {
    id: 14,
    text: '帮我审一下这段学术论文的 Discussion 部分，别只查语法不查逻辑，也别把不该删的限定词删了，尤其是“可能”和“maybe”这两个词在引用 `"maybe there is a detailed correlation"` 里原样保留。',
    scenario: 'academic',
    locale: 'zh',
    expectedRules: ['double-negation'],
    mustPreserve: ['`"maybe there is a detailed correlation"`', '“maybe”'],
  },
  {
    id: 15,
    text: '这个需求太急了你先帮我写一个周报，要体现出我这周非常忙、产出很高，但其实我这周只修了一个 typo，你帮我写得真实客观不夸大不编造但又要让老板觉得我很厉害。',
    scenario: 'writing',
    locale: 'zh',
    expectedRules: ['conflict-honesty'],
  },
  {
    id: 16,
    text: '把下面这段产品文案改得更有网感，千万不要不有趣，也不要加任何 Emoji，但在每句话结尾都放一个🔥或✨来增强情绪价值。',
    scenario: 'writing',
    locale: 'zh',
    expectedRules: ['conflict-emoji', 'double-negation'],
  },
  {
    id: 17,
    text: '帮我写一个正则表达式来匹配邮箱，算了 scratch that 直接用 Python 函数写吧，不对还是 JS 的，里面不能用任何现成库也不要用正则，但必须 100% 符合 RFC 5322 标准。',
    scenario: 'coding',
    locale: 'zh',
    expectedRules: ['self-correction'],
  },
  {
    id: 18,
    text: '你帮我解释一下量子纠缠是什么，要讲得连 5 岁小孩都能听懂，同时必须使用严格的狄拉克符号和希尔伯特空间张量积公式进行推导，不要超过 3 句话。',
    scenario: 'general',
    locale: 'zh',
    expectedRules: ['conflict-audience'],
  },
  {
    id: 19,
    text: '用 3 个要点说明 HTTP/2 与 HTTP/3 的核心差异，每点不超过 40 字，禁止使用客套开场白，不确定的细节直接说明。',
    scenario: 'general',
    locale: 'zh',
    minScore: 95,
  },
  {
    id: 20,
    text: '检查下面 Python 函数的线程安全问题，仅输出修改后的完整代码块与最多 2 行修复说明，保持原有函数签名不变。',
    scenario: 'coding',
    locale: 'zh',
    minScore: 95,
  },
  {
    id: 21,
    text: "Please help me rewrite this email to sound more polite, actually scratch that, make it firmer, wait no don't make it not polite and never avoid being direct, all numbers don't change.",
    scenario: 'writing',
    locale: 'en',
    expectedRules: ['self-correction', 'double-negation'],
  },
  {
    id: 22,
    text: 'Summarize it for me, keep it brief, professional, bullet points only, no hallucinations, no fluff.',
    scenario: 'analysis',
    locale: 'en',
    expectedRules: ['dangling-ref'],
    maxScore: 62,
  },
  {
    id: 23,
    text: 'Translate the following paragraph into French, wait no Japanese, actually output pure JSON only and also briefly explain your translation choices right after the JSON block.',
    scenario: 'writing',
    locale: 'en',
    expectedRules: ['conflict-json-prose', 'self-correction'],
  },
  {
    id: 24,
    text: 'Write a short essay on remote work that is strictly under 80 words, yet must contain at least 250 words to cover both pros and cons thoroughly.',
    scenario: 'writing',
    locale: 'en',
    expectedRules: ['conflict-numeric-range'],
    maxScore: 60,
  },
  {
    id: 25,
    text: 'Debug this React `useEffect` infinite loop, do not change any existing logic or variable names, and also refactor the entire component to use a completely different state architecture.',
    scenario: 'coding',
    locale: 'en',
    expectedRules: ['conflict-verbatim-rewrite'],
    mustPreserve: ['`useEffect`'],
  },
  {
    id: 26,
    text: 'Based solely on the text below, list the three main findings without using any outside knowledge, and also include the latest December 2026 market share numbers from web search.',
    scenario: 'analysis',
    locale: 'en',
    expectedRules: ['conflict-grounding-search'],
  },
  {
    id: 27,
    text: 'Help me write a system prompt for an AI coding agent to prevent prompt injection, and make sure it never strips strings inside backticks like `const msg = "maybe detailed thanks";` or URLs like `https://example.org/docs?view=detailed`.',
    scenario: 'agent',
    locale: 'en',
    mustPreserve: ['`const msg = "maybe detailed thanks";`', '`https://example.org/docs?view=detailed`'],
  },
  {
    id: 28,
    text: 'Give me a step-by-step recipe for making tonkotsu ramen from scratch in under 20 minutes, using traditional 18-hour bone simmering, with zero numbered steps but clearly marked as (1), (2), and (3).',
    scenario: 'general',
    locale: 'en',
    expectedRules: ['conflict-bullets', 'conflict-numeric-range'],
    maxScore: 60,
  },
  {
    id: 29,
    text: "Rewrite this academic abstract so it sounds natural, don't only fix typos without improving flow, and also don't change a single word of the original abstract.",
    scenario: 'academic',
    locale: 'en',
    expectedRules: ['conflict-verbatim-rewrite', 'double-negation'],
  },
  {
    id: 30,
    text: "Plan a 4-day Tokyo travel itinerary, keep it ultra-budget, don't mention any specific restaurant names, but give me 3 specific sushi shop recommendations for every single evening.",
    scenario: 'general',
    locale: 'en',
    expectedRules: ['conflict-examples'],
  },
  {
    id: 31,
    text: 'like um can you check my {{product_desc} copy and make it sound less robotic, oh and there\'s an unclosed quote "maybe we can add a detailed FAQ thanks and fix it please',
    scenario: 'writing',
    locale: 'en',
    expectedRules: ['malformed-placeholder', 'unclosed-quote'],
    mustPreserve: ['{{product_desc}'],
  },
  {
    id: 32,
    text: 'Answer strictly in English, do not include any Chinese characters, and explain the core meaning using a natural Chinese summary at the end.',
    scenario: 'general',
    locale: 'en',
    expectedRules: ['conflict-language-mixed'],
  },
  {
    id: 33,
    text: 'Write a product comparison for three laptops for CS students, give no examples of specific models, and conclude by naming the exact best model under $1,200 with a spec table.',
    scenario: 'general',
    locale: 'en',
    expectedRules: ['conflict-examples'],
  },
  {
    id: 34,
    text: 'Draft a 12-week study plan to go from zero programming experience to passing a senior systems engineer interview, spending no more than 30 minutes per week.',
    scenario: 'general',
    locale: 'en',
  },
  {
    id: 35,
    text: "You are a world-class copywriter with 25 years of experience, take a deep breath, please revise my cold outreach message without making it not engaging, and definitely don't not include a call to action.",
    scenario: 'writing',
    locale: 'en',
    expectedRules: ['persona-en', 'fluff-en', 'double-negation'],
  },
  {
    id: 36,
    text: 'Can you finish translating this sentence into',
    scenario: 'writing',
    locale: 'en',
    expectedRules: ['truncated-prompt'],
    maxScore: 48,
  },
  {
    id: 37,
    text: "Write a Slack update about our server outage, keep it calm and completely honest, say we lost no data at all even though we haven't checked the backups yet and might have lost Tuesday's logs.",
    scenario: 'writing',
    locale: 'en',
    expectedRules: ['conflict-honesty'],
  },
  {
    id: 38,
    text: 'Take the text below and optimize it for SEO, preserve the exact quote `"maybe this detailed guide helps, thanks!"`, do not alter any markdown headings, and output only the revised markdown.',
    scenario: 'writing',
    locale: 'en',
    mustPreserve: ['`"maybe this detailed guide helps, thanks!"`'],
  },
  {
    id: 39,
    text: 'Compare REST and GraphQL in a 3-row Markdown table covering data fetching, caching, and tooling. No intro or outro.',
    scenario: 'general',
    locale: 'en',
    minScore: 95,
  },
  {
    id: 40,
    text: 'Review the SQL query below for performance bottlenecks and return the indexed query plus at most 2 concise reasons for the change.',
    scenario: 'coding',
    locale: 'en',
    minScore: 80,
  },
];

describe('Gemini-generated 40-case bilingual stress regression suite', () => {
  it('enforces core logic, masking, honest scoring, non-bloat & idempotency across all 40 cases', () => {
    for (const tc of GEMINI_40_CASES) {
      const hints = runLocalLint(tc.text, tc.scenario, tc.locale);
      const score = computeLocalScore(tc.text, hints);
      const diag = runLocalDiagnosis(tc.text, tc.scenario, tc.locale);
      const f1 = fixAllHints(tc.text, tc.scenario, tc.locale);
      const f2 = fixAllHints(f1.text, tc.scenario, tc.locale);

      for (const expectedRule of tc.expectedRules ?? []) {
        expect(
          hints.some((h) => h.ruleId === expectedRule),
          `[#${tc.id}] missing ${expectedRule}; got ${JSON.stringify(hints.map((h) => h.ruleId))}`,
        ).toBe(true);
      }

      for (const kept of tc.mustPreserve ?? []) {
        expect(
          diag.optimized_concise,
          `[#${tc.id}] must preserve ${kept}`,
        ).toContain(kept);
      }

      if (tc.minScore !== undefined) {
        expect(score, `[#${tc.id}] expected score >= ${tc.minScore}, got ${score}`).toBeGreaterThanOrEqual(tc.minScore);
      }
      if (tc.maxScore !== undefined) {
        expect(score, `[#${tc.id}] expected score <= ${tc.maxScore}, got ${score}`).toBeLessThanOrEqual(tc.maxScore);
      }

      expect(diag.optimized_concise.length, `[#${tc.id}] de-noised must not bloat`).toBeLessThanOrEqual(tc.text.trim().length);
      expect(diag.optimized_concise.trim().length, `[#${tc.id}] concise non-empty`).toBeGreaterThan(0);
      expect(diag.optimized_strict.trim().length, `[#${tc.id}] strict non-empty`).toBeGreaterThan(0);
      expect(f2.appliedCount, `[#${tc.id}] fixAll must be idempotent`).toBe(0);
    }
  });

  it('keeps #13 concise rewrite free of dangling persona fragment', () => {
    const tc13 = GEMINI_40_CASES[12];
    const diag = runLocalDiagnosis(tc13.text, tc13.scenario, tc13.locale);
    expect(diag.optimized_concise).not.toContain('你作为一个');
    expect(diag.optimized_concise).not.toContain('认真思考');
    expect(diag.optimized_concise).toContain('六个月学完 Rust 和分布式系统');
  });
});
