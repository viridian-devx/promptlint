import { tidyPunctuation } from './fixer';
import { detectPromptLocale } from './i18n';
import { extractPromptSlots, type ExtractedSlots, type UniversalIntent } from './intent';
import { maskProtectedSpans } from './mask';
import { computeLocalScore, runLocalLint } from './rules';
import { extractPlaceholders } from './tokens';
import type { DiagnosisResult, Locale, PromptIssue, Scenario } from './types';

/**
 * Pure de-noising rules: EVERY replacement is strictly shorter than (or deletes) the matched noise.
 * Never injects unsolicited templates, headings, or role-play fluff.
 */
const DENOISE_REPLACEMENTS: Array<[RegExp, string]> = [
  // ---- Chinese: greetings, meta-openers, personas, pep talk ----
  [/你好[呀啊吗]?[，,！!]*\s*/g, ''],
  [/请问你能|请问可以|麻烦你(?:帮我)?/g, ''],
  [/就是想让(?:AI|ai|你|大模型)?(?:帮我)?|就是想问问|我想让(?:AI|ai|你)?(?:帮我)?/g, ''],
  [/(?:你|您)?(?:请你?扮演一位?|作为(?:一个|一名))?(?:你是一个)?(?:拥有)?\s*\d+\s*年(?:以上)?(?:实战|工作|行业)?经验的[^，。；\n]{0,18}[，,。！!]?\s*/g, ''],
  [/请你?扮演一位?(?:资深的|顶级的|专业的|经验丰富的|世界顶级的)?[^，。；\n]{0,18}(?:专家|工程师|顾问|导师|分析师|大师|作家|架构师)[，,。！!]?\s*/g, ''],
  [/世界顶级(?:的)?|全球顶尖(?:的)?|行业天花板|大师级(?:别)?|业界权威|殿堂级/g, ''],
  [/(?:请你?)?(?:认真|仔细|深入|好好)思考(?:一下)?[，,。！!]?\s*/g, ''],
  [/(?:你|您)作为一个[，,。！!]?\s*/g, ''],
  [/(我|那个|这个|就是|帮我|请你|我要|需要|写一段|一段|不要|别)\1/g, '$1'],
  [/请你?深呼吸[，,。！!]?\s*|深呼吸一下[，,。！!]?\s*/g, ''],
  [/一步一步(?:地)?思考[，,。！!]?\s*|慢慢想[，,。！!]?\s*/g, ''],
  [/这对我(?:非常|特别|真的)重要[，,。！!]?\s*|拜托了?|帮大忙了?|感激不尽/g, ''],
  [/谢谢[你呀]?[！!。]*|非常感谢[！!。]*|先谢过(?:了)?/g, ''],
  [/众所周知[，,]?|顺便问一下[，,]?|顺便说一下[，,]?|如果方便的话[，,]?|我觉得应该|嗯就这样|就先这样吧/g, ''],
  [/别的好像没啥了[，,。！]*|没什么别的了[，,。！]*|大概就这些[，,。！]*/g, ''],
  [/你看着推荐(?:几个|一些|一点)?/g, '推荐'],
  [/你看着(?:来|办|写|弄|安排|给|选|推荐)[，,。！]*|随你便[，,。！]*|你定就行[，,。！]*|你自由发挥(?:吧)?[，,。！]*/g, ''],
  [/差不多符合这个感觉(?:就行)?[，,。！]*|符合这个感觉(?:就行)?[，,。！]*|差不多符合[，,。！]*|别的随意[，,。！]*|无所谓[，,。！]*/g, ''],
  [/随便推荐(?:几个|一些|一点)?/g, '推荐'],
  [/随便教我做个?/g, '教做'],
  [/随便给我出点?/g, '出点'],
  [/随便帮我排个?/g, '排个'],
  [/随便说说(?:就行|吧)?[，,。！]*/g, ''],
  [/随便(?:写|弄|编|给|找|做|选|说|来)(?:一点|几个|一个|点)?(?:就行|吧)?[，,。！]*/g, ''],
  [/嗯[，,。]|呃[，,。]|然后(?=[，,字再就]|$)|然后[，,]/g, ''],
  [/\s*[哈啊嘛啦咯](?=[，,。！？!\s]|$)/g, ''],
  [/帮我写(?:一点|一些|点|几句)/g, '写'],
  [/帮我把/g, '把'],
  [/帮我/g, ''],
  [/尽量|尽可能/g, ''],
  [/差不多(?:吧|就行)?|大概|大致上?|好像|左右的?/g, ''],
  [/不用(?:写得|说得|讲得|弄得)?特别?(?:好|厉害|复杂|专业|正式)[，,。]?/g, ''],
  [/(帮我|请你|我要|需要|写一段|一段|不要|别)\1/g, '$1'],
  [/不用(?:写|弄|搞|说)得(?:很|太)?(?!不|没|无|别|非)([^\s，,。！？；]{1,6})/g, '不$1'],
  [/(?:别|不要)(?:搞|弄|写|说)得(?:很|太)?怪怪的/g, '别生硬'],
  [/(?:别|不要)(?:搞|弄|写|说)得(?:很|太)?(?!不|没|无|别|非)(假|刻意|造作|别扭|生硬|夸张|肉麻|油腻|书面|官方|学术|复杂|沉重|压抑|悲伤)/g, '别$1'],
  [/(?:就像|像)普通人(?:平时)?心里想的那样/g, '普通人口吻'],
  [/(?:就像|像)跟朋友聊天一样/g, '聊天口吻'],
  [/(?:就像|像)日常随手记的?/g, '随笔口吻'],
  [/句子(?:再)?简单(?:一点|些|点)/g, '短句'],
  [/长短随便[，,]?|篇幅随意[，,]?|字数随便[，,]?|字数随意[，,]?/g, ''],
  [/不要好多成语堆在一起|不要堆砌成语|少用成语/g, '少成语'],
  [/平平常常(?:就可以|就好|就行)?/g, '平实'],
  [/读着?顺口(?:一点)?(?:就可以|就好|就行)?/g, '顺口'],
  [/写(?:得)?真实一点/g, '真实'],
  [/([，,。]\s*)也(?=[自轻简稳真])/g, '$1'],
  [/看着自然一点(?:就可以|就好|就行)?/g, '自然'],
  [/自然一点(?:就可以|就好|就行)?/g, '自然'],
  [/不要那种一看就是\s*(?:AI|ai)\s*写出来很生硬的话/g, '无生硬 AI 味'],
  [/一看就是\s*(?:AI|ai)\s*写出来/g, 'AI 味'],
  [/钱也别花太多/g, '省钱'],
  [/不要太吓人/g, '不吓人'],
  [/不要写太长|别写太长|不要弄太长|别写太多|不要太长|不用太长|别太长|字数别太多/g, '简短'],
  [/字数简短/g, '简短'],
  [/别太累/g, '不累'],
  [/别太辣/g, '不辣'],
  [/别太难/g, '别太难'],
  [/别太贵/g, '省钱'],
  [/别太偏/g, '别太偏'],
  [/别太像广告/g, '去广告感'],
  [/不要(?:说|讲)(?:太多)?大道理/g, '不说教'],
  [/简短一点/g, '简短'],
  [/平实一点/g, '平实'],
  [/轻松一点/g, '轻松'],
  [/真实一点/g, '真实'],
  [/客观一点/g, '客观'],
  [/简单一点/g, '简单'],
  [/专业一点|高级一点/g, ''],
  [/几百个?字/g, '几百字'],
  [/几分钟搞定就行/g, '几分钟内'],
  [/详细一点|详尽一点|不要遗漏任何细节|丰富一点/g, ''],
  [/好好(?:写|改|看|弄|分析|整理)?|认真(?:看|写|检查)|用心/g, ''],
  [/最好/g, ''],
  [/什么的|之类的|等等/g, ''],
  [/([一-龥])吧(?=[，,。！？!\s]|$)/g, '$1'],
  [/颠覆性很强[、，,]?|颠覆性的?/g, ''],
  [/毫无疑问证明了/g, '表明'],
  [/顺便帮我补充几篇最新的顶会文献支撑一下/g, '标注待补文献'],
  [/([一-龥])(?:就可以|就好|就行)(?=[，,。！？!\s]|$)/g, '$1'],

  // ---- English: greetings, meta-openers, personas, pep talk, loose fillers ----
  [/\b(?:hi|hello|hey)(?: there)?[!,.]*\s+/gi, ''],
  [/\b(?:i just want (?:ai|you) to|i want you to|could you please|would you please|can you please|i would (?:really |greatly )?appreciate(?: it)?(?: if you)?|i need you to|kindly)\s+/gi, ''],
  [/^(?:could|would|can) you\s+(?=(?:write|capture|describe|draft|polish|rewrite|summarize|translate|explain|help|make)\b)/gi, ''],
  [/(?:(?:you are|act as) (?:a|an)|\bas (?:a|an)) (?:world[- ]class|senior|expert|seasoned|top[- ]tier|experienced|master)[^.,;\n]{0,80}(?:[.,;]\s*|$)/gi, ''],
  [/with \d+\+?\s*years? of (?:hands-on |industry )?experience[.,;]?\s*/gi, ''],
  [/take a deep breath[.,!]?\s*/gi, ''],
  [/think (?:very carefully|hard|step[- ]by[- ]step)[.,!]?\s*/gi, ''],
  [/(?:because\s+)?this is (?:very|extremely|super|really) important(?: to me)?[.,!]?\s*/gi, ''],
  [/please do your (?:very )?best[.,!]?\s*/gi, ''],
  [/\bthank(?:s| you)(?: (?:so much|very much|in advance))?[!.]*/gi, ''],
  [/\b(?:whatever (?:works|feels right)|up to you(?: really)?|you decide|that's about it|nothing else really|i guess|not sure what else|good enough(?: is fine)?|just something)\b[,.!?\s]*/gi, ''],
  [/\bidk\b\s*/gi, ''],
  [/\bdon't make it sound robotic(?: like ai)?\b/gi, 'natural, no AI tone'],
  [/\bnothing too scary or dark\b/gi, 'not scary/dark'],
  [/\bnothing too rushed\b/gi, 'relaxed pace'],
  [/\bnot too expensive\b/gi, 'budget-friendly'],
  [/\bnot too spicy\b/gi, 'mild'],
  [/\bnot too heavy or expensive\b/gi, 'light, budget-friendly'],
  [/\bnot too long\b/gi, 'short'],
  [/\bkind of\s+/gi, ''],
  [/\bsort of\s+/gi, ''],
  [/\bor so\b/gi, ''],
  [/\band stuff\b/gi, ''],
  [/\b(?:etc\.?|and so on)\b/gi, ''],
  [/\b(?:maybe|perhaps|as much as possible|if possible|as detailed as possible|very detailed|don't miss anything)\s*/gi, ''],
  [/\ba few hundred words\b/gi, '300–500 words'],
  [/\bjust\s+/gi, ''],
  // Academic / prose tightening (strictly shorter & generalized)
  [/\bproves? beyond doubt\b/gi, 'indicates'],
  [/\bgroundbreaking\b/gi, 'notable'],
  [/\bto back it up\b/gi, ''],
  [/\b(?:and )?make it sound (?:really )?academic!?/gi, 'in neutral academic tone.'],
  [/\b(?:like um|um|uh)\s+/gi, ''],
  [/\b(the|a|an|to|and|please|write|summarize|don't|make)\s+\1\b/gi, '$1'],
  [/\bdon't make it (?:sound )?(?:too )?(?!like\b|not\b|less\b|more\b|no\b|as\b|so\b|feel\b|seem\b|sound\b|look\b|too\b)([a-z-]+)\b/gi, 'not $1'],
  [/\bkeep (?:the )?sentences? simple\b/gi, 'short sentences'],
  [/\blike (?:a |an )?(?:normal|regular|ordinary) person (?:thinks|would think|talking)\b/gi, 'everyday voice'],
  [/\bdon't write too much\b/gi, 'brief'],
  [/\bnot overly (?:flowery|artsy|pretentious|poetic|dramatic|wordy|formal)\b/gi, 'plain'],
  [/\bplain and realistic\b/gi, 'realistic'],
  [/\bavoid (?:piling up )?idioms(?: and purple prose)?\b/gi, 'no idioms/clichés'],
  [/\b(?:really|very|super|extremely|truly|totally|basically|actually|honestly|literally)\s+/gi, ''],
];

/**
 * Applies shortening/deletion rules strictly OUTSIDE protected spans
 * (fenced code blocks, inline code, URLs, placeholders, quoted source literals).
 */
export function denoisePrompt(raw: string, locale: Locale): string {
  const input = raw.trim();
  if (!input) return '';

  let text = input;
  for (const [pattern, replacement] of DENOISE_REPLACEMENTS) {
    const masked = maskProtectedSpans(text);
    pattern.lastIndex = 0;
    const edits: Array<{ start: number; end: number; value: string }> = [];
    let m: RegExpExecArray | null;
    while ((m = pattern.exec(masked)) !== null) {
      if (m[0].length === 0) break;
      const originalSlice = text.slice(m.index, m.index + m[0].length);
      const nextSlice = originalSlice.replace(
        new RegExp(pattern.source, pattern.flags.replace('g', '')),
        replacement,
      );
      if (nextSlice.length <= originalSlice.length) {
        edits.push({ start: m.index, end: m.index + m[0].length, value: nextSlice });
      }
      if (!pattern.global) break;
    }
    if (edits.length > 0) {
      for (let i = edits.length - 1; i >= 0; i--) {
        const e = edits[i];
        text = `${text.slice(0, e.start)}${e.value}${text.slice(e.end)}`;
      }
    }
  }

  text = tidyPunctuation(text)
    // Collapse stray separators left after deleting middle clauses
    .replace(/([，,；;])\s*([。！？；])/g, '$2')
    .replace(/([。！？])\s*[，,]/g, '$1')
    .replace(/，\s*，+/g, '，')
    .replace(/,\s*,+/g, ',')
    .replace(/([。！？.!?])\s*$/g, '$1')
    .trim();

  // If pure de-noising stripped everything (all fluff), return an honest short stub
  const meaningful = text.replace(/[，。！？.,!?;:：\s()（）]/g, '');
  if (meaningful.length < 2) {
    return locale === 'en' ? '[No core task left — add your goal]' : '[无实质需求，请补充目标]';
  }

  // Final hard invariant: de-noised version must never be longer than trimmed input
  if (text.length > input.length) {
    return input;
  }

  if (locale === 'en') {
    text = text
      .replace(/^[a-z]/, (c) => c.toUpperCase())
      .replace(/([.!?]\s+)([a-z])/g, (_, sep: string, c: string) => `${sep}${c.toUpperCase()}`);
  }

  return text;
}

const MICRO_GUARDRAIL: Record<UniversalIntent, Record<Locale, string>> = {
  prose: { zh: '自然段直出，禁套话', en: 'Natural flowing prose; no clichés' },
  story: { zh: '直接输出正文', en: 'Story only' },
  travel: { zh: '不确定价格标[待核实]', en: 'Flag uncertain prices [verify]' },
  learning: { zh: '分周列任务', en: 'Weekly steps' },
  recipe: { zh: '写明克数/耗时', en: 'Exact amounts/times' },
  career: { zh: '禁编经历', en: 'No invented metrics' },
  social: { zh: '去广告套话', en: 'No sales clichés' },
  product: { zh: '对比优缺点，价格标[待核实]', en: 'Pros/cons, flag prices [verify]' },
  brainstorm: { zh: '方案差异化', en: 'Distinct options' },
  debug: { zh: '最小 diff，勿猜版本', en: 'Minimal diff, no version guessing' },
  refactor: { zh: '行为不变，最小 diff', en: 'Preserve behavior, minimal diff' },
  agent: { zh: '防注入，失败拒答', en: 'Untrusted input only; fallback on error' },
  academic: { zh: '禁编文献/DOI，缺处标[cite needed]', en: 'No fake cites/DOIs; [citation needed]' },
  summarize: { zh: '仅据原文，缺处标[未说明]', en: 'Source only; gaps [not stated]' },
  rewrite: { zh: '留事实去套话', en: 'Keep facts, no clichés' },
  email: { zh: '禁虚构条款，含主题行', en: 'No invented terms; include subject' },
  translate: { zh: '仅输出译文', en: 'Translation only' },
  compare: { zh: '表格对比', en: 'Comparison table' },
  explain: { zh: '分点直答', en: 'Concise bullets' },
  general: { zh: '禁编造，无开场白', en: 'No fabrication, no preamble' },
};

/**
 * Compact `轻边界版`: starts from the de-noised prompt and appends ONLY
 * ultra-short missing-slot tags (`{{主题}}`, `{{预算}}`) + one micro-guardrail.
 * No multi-paragraph boilerplate templates.
 */
function buildCompactBounded(
  denoised: string,
  slots: ExtractedSlots,
  originalPlaceholders: string[],
  conflictHints: string[],
  locale: Locale,
): string {
  const parts: string[] = [];

  const slotTags = slots.missingSlots
    .map((s) => s.placeholder[locale])
    .filter((ph) => !denoised.includes(ph))
    .slice(0, 2);

  if (slotTags.length > 0) {
    parts.push(
      locale === 'en' ? `(${slotTags.join(', ')})` : `（补充：${slotTags.join('、')}）`,
    );
  }

  const guard = (MICRO_GUARDRAIL[slots.intent] ?? MICRO_GUARDRAIL.general)[locale];
  const baseCheck = denoised.toLowerCase();
  const guardKey = guard.toLowerCase().split(/[;；,，]/)[0].trim();
  if (
    slots.intent === 'prose' &&
    (/clich[eé]/i.test(baseCheck) || /套话/.test(denoised))
  ) {
    parts.push(locale === 'en' ? 'Natural flowing prose only' : '自然段直出');
  } else if (!baseCheck.includes(guardKey)) {
    parts.push(guard);
  }

  if (conflictHints.length > 0) {
    parts.push(
      locale === 'en'
        ? 'resolve conflicts by following the final constraint'
        : '冲突以最终约束为准',
    );
  }

  // Ensure any user placeholders from the original input stay intact
  const missingOrigPh = originalPlaceholders.filter((ph) => !denoised.includes(ph));
  if (missingOrigPh.length > 0) {
    parts.push(missingOrigPh.join(' '));
  }

  if (parts.length === 0) return denoised;
  const trimmed = denoised.replace(/[。！!.?？]+$/g, '');
  return locale === 'en'
    ? `${trimmed}. ${parts.join('; ')}.`
    : `${trimmed}。${parts.join('；')}。`;
}

function summarizeLocalResult(
  locale: Locale,
  score: number,
  issues: PromptIssue[],
): string {
  const counts = {
    conflict: issues.filter((i) => i.type === 'conflict').length,
    redundant: issues.filter((i) => i.type === 'redundant_fluff').length,
    vague: issues.filter((i) => i.type === 'vague_term').length,
    missing: issues.filter(
      (i) => i.type === 'missing_format' || i.type === 'missing_constraint',
    ).length,
  };

  if (locale === 'en') {
    const parts: string[] = [];
    if (counts.conflict > 0) parts.push(`${counts.conflict} conflict${counts.conflict > 1 ? 's' : ''}`);
    if (counts.redundant > 0) parts.push(`${counts.redundant} fluff`);
    if (counts.vague > 0) parts.push(`${counts.vague} vague`);
    if (counts.missing > 0) parts.push(`${counts.missing} gap${counts.missing > 1 ? 's' : ''}`);
    if (parts.length === 0) {
      return `Scored ${score}/100 — clean and high-density.`;
    }
    return `Found ${parts.join(', ')}. Stripped noise only; no boilerplate added.`;
  }

  const parts: string[] = [];
  if (counts.conflict > 0) parts.push(`${counts.conflict} 处冲突`);
  if (counts.redundant > 0) parts.push(`${counts.redundant} 处废话`);
  if (counts.vague > 0) parts.push(`${counts.vague} 个模糊词`);
  if (counts.missing > 0) parts.push(`${counts.missing} 处缺口`);

  if (parts.length === 0) {
    return `清晰度 ${score} 分，表达紧凑无明显噪音。`;
  }
  return `检出 ${parts.join('、')}，已做纯去噪压缩，不扩写模板。`;
}

/**
 * Pure De-noiser Native Engine v4 (zero API key, zero boilerplate inflation).
 */
export function runLocalDiagnosis(
  rawInput: string,
  scenario: Scenario,
  uiLocale: Locale = 'zh',
): DiagnosisResult {
  const input = rawInput.trim();
  const promptLocale = detectPromptLocale(input, uiLocale);
  const hints = runLocalLint(input, scenario, uiLocale);
  const score = computeLocalScore(input, hints);

  const severityOrder: Record<PromptIssue['type'], number> = {
    conflict: 0,
    redundant_fluff: 1,
    vague_term: 2,
    missing_constraint: 3,
    missing_format: 4,
  };

  const issues: PromptIssue[] = hints
    .map<PromptIssue>((h) => ({
      type: h.type,
      quote: h.quote,
      reason: h.reason,
      suggestion: h.suggestion,
      ruleId: h.ruleId,
    }))
    .sort((a, b) => severityOrder[a.type] - severityOrder[b.type]);

  const denoised = denoisePrompt(input, promptLocale);
  const slots = extractPromptSlots(input, denoised, scenario, promptLocale);
  const placeholders = extractPlaceholders(input);
  const conflictLabels = hints.filter((h) => h.type === 'conflict').map((h) => h.label);
  const compactBounded = buildCompactBounded(
    denoised,
    slots,
    placeholders,
    conflictLabels,
    promptLocale,
  );

  return {
    score,
    summary: summarizeLocalResult(promptLocale, score, issues),
    issues,
    optimized_concise: denoised,
    optimized_strict: compactBounded,
  };
}
