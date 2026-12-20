import { detectTextLocale } from './i18n';
import { maskProtectedSpans } from './mask';
import { computeReadability } from './readability';
import {
  DEFAULT_CLEAN_OPTIONS,
  type CleanOptions,
  type ContentMode,
  type IssueType,
  type Locale,
  type SlopHint,
} from './types';

interface SlopRule {
  id: string;
  type: IssueType;
  optionKey: keyof CleanOptions;
  pattern: RegExp;
  minMatches?: number;
  label: Record<Locale, string>;
  reason: Record<Locale, string>;
  suggestion: Record<Locale, string>;
}

const SLOP_RULES: SlopRule[] = [
  // ================= AI FRAMING (客套首尾) =================
  {
    id: 'framing-open-zh',
    type: 'ai_framing',
    optionKey: 'cutFraming',
    pattern:
      /(?:(?:好的|当然可以|没问题|当然|我很乐意)[！!，,。]*[ \t]*)+(?:这是一个(?:非常|很)?好的(?:问题|提议|想法)[！!。]*[ \t]*)?(?:(?:下面|以下)(?:是|为|我)(?:你|您)?(?:一封|一篇|一段|一份|一个)?(?:为|给)?(?:你|您)?(?:准备|生成|整理|撰写|起草|润色|提供|总结)?(?:了)?[^：:\n]{0,60}[：:][ \t]*(?:\n+)?)?|(?:下面|以下)(?:是|为|我)(?:你|您)?(?:一封|一篇|一段|一份|一个)?(?:为|给)?(?:你|您)?(?:准备|生成|整理|撰写|起草|润色|提供|总结)?(?:了)?[^：:\n]{0,60}[：:][ \t]*(?:\n+)?|这是一个(?:非常|很)?好的(?:问题|提议|想法)[！!。]*[ \t]*|亲爱的用户[，,][ \t]*非常理解您此刻焦急的心情[！!，,。]?[ \t]*|亲爱的用户[，,][ \t]*/g,
    label: { zh: 'AI/客服开场客套', en: 'AI preamble' },
    reason: {
      zh: '典型的聊天机器人或模板客服开场白，放在正文里显得机械。',
      en: 'Classic chatbot or template opener that reads artificial.',
    },
    suggestion: { zh: '直接删去，第一句就进主题。', en: 'Delete it and open directly with your point.' },
  },
  {
    id: 'framing-close-zh',
    type: 'ai_framing',
    optionKey: 'cutFraming',
    pattern:
      /希望(?:这(?:篇|个|些|份)?(?:内容|回答|文章|建议|邮件|回复)?)?(?:能)?(?:帮到|对)(?:你|您)(?:有所帮助|有帮助|有用)?[！!。]*[ \t]*(?:如果(?:你|您)?还有(?:任何|其他)?(?:问题|疑问|需要)[，,。]?(?:请)?随时(?:告诉我|提问|联系我)[！!。]*)?|(?:如果)?(?:你|您)?还需要调整(?:语气|长度|风格|内容)[^！!。\n]{0,36}[！!。]?|(?:如有|如果(?:你|您)还有)(?:任何|其他)?(?:进一步)?(?:需要协助的地方|问题|疑问)[，,。]?(?:请)?随时(?:告诉我|联系(?:我们|我))[！!。]*|如有(?:任何)?疑问[，,]?欢迎随时交流[！!。]*|希望这封(?:邮件|信)一切安好[，,。！!]*|非常抱歉在这个节点打扰您[，,。]?[ \t]*(?:也)?|由此给您带来的(?:任何)?(?:潜在)?不便[，,]?我们深表歉意[，,。]?[ \t]*(?:也)?|(?:也)?期待您的宝贵回复[，,。]?|祝您生活愉快[！!。]?/g,
    label: { zh: 'AI 结尾/客服套话', en: 'AI sign-off' },
    reason: {
      zh: '客服式收尾或过度客套模板，削弱真实感。',
      en: 'Assistant sign-off or stiff cliché that weakens human tone.',
    },
    suggestion: { zh: '直接删去或改为简短自然的收尾。', en: 'Cut it or end plainly.' },
  },
  {
    id: 'framing-open-en',
    type: 'ai_framing',
    optionKey: 'cutFraming',
    pattern:
      /^(?:(?:certainly|sure(?: thing)?|of course|absolutely|great question|that's a (?:very |really )?(?:great|insightful|good) (?:question|point))[!,.]*[ \t]*)+(?:here(?:'s| is| are) (?:a |the |your |an )?[^:\n]{0,110}[:.][ \t]*(?:\n+)?)?|\bi (?:truly |sincerely )?hope this (?:email|message|note) finds you well(?: and [^.!?\n]{0,60})?[.,!]*[ \t]*/gim,
    label: { zh: '英文 AI 开场白', en: 'AI preamble' },
    reason: { zh: '常见 AI 客套开场，读起来像机器生成。', en: 'Recognizable chatbot opener that delays the real point.' },
    suggestion: { zh: '删去开场客套，直入第一句观点。', en: 'Cut it and open with your actual sentence.' },
  },
  {
    id: 'framing-close-en',
    type: 'ai_framing',
    optionKey: 'cutFraming',
    pattern:
      /(?:i hope this helps[!.]*[ \t]*)?(?:(?:please )?let me know|feel free to reach out) if (?:you (?:have any (?:other |further )?questions|need anything else)|you'd like me to (?:make|adjust|tweak|rewrite)[^!.\n]{0,50})[!.]*|i hope this helps[!.]*|agree\?[ \t]*drop your thoughts below[!.]*/gi,
    label: { zh: '英文 AI/社媒结尾套话', en: 'AI sign-off' },
    reason: { zh: '典型助手式收尾或模板互动话术。', en: 'Generic assistant sign-off or engagement bait.' },
    suggestion: { zh: '删除收尾套话。', en: 'Delete the closing filler.' },
  },
  {
    id: 'framing-summary-zh',
    type: 'ai_framing',
    optionKey: 'cutFraming',
    pattern: /(?:总而言之|综上所述|归根结底|简而言之|总的来说|说到底)[，,][ \t]*/g,
    label: { zh: '八股总结词', en: 'Formulaic wrap-up' },
    reason: { zh: '生硬的八股转场，删掉后衔接更自然利落。', en: 'Formulaic transition; cutting it sharpens the conclusion.' },
    suggestion: { zh: '直接陈述结论，不必加总结帽词。', en: 'State the takeaway directly without the wrapper.' },
  },
  {
    id: 'framing-summary-en',
    type: 'ai_framing',
    optionKey: 'cutFraming',
    pattern: /\b(?:in conclusion|to summarize|all in all|in summary|ultimately|at the end of the day)[,][ \t]*/gi,
    label: { zh: '英文八股总结', en: 'Formulaic wrap-up' },
    reason: { zh: '常见作文式收尾过渡词。', en: 'Overused summary crutch that signals automated writing.' },
    suggestion: { zh: '直接写出核心结论。', en: 'Cut it and state the conclusion directly.' },
  },

  // ================= BUZZWORDS (空洞大词) =================
  {
    id: 'buzzword-corp-zh',
    type: 'buzzword',
    optionKey: 'plainWords',
    pattern:
      /穿透表象看本质|单一维度的(?:流量)?博弈|系统性大考|长期主义视野|构筑起?难以逾越的护城河|充满挑战与机遇的周期|始终保持高度协同|稳步推进各项核心工作|奠定了坚实的?理论基础|奠定了坚实基础|以结果为导向|在不断变化的市场环境中寻找确定性|推动整体业务迈上新台阶|全面且深入的评估|赋能|抓手(?!卡扣|结构|夹具|机构|开关|把手|配件|螺母|螺丝|孔|槽|机械)|闭环(?!温控|控制|反馈|系统|电路|回路|电机|伺服|制冷|空调|管路)|降本增效|颗粒度|对齐(?!表格|文档|文字|排版|页面|图片|按钮|坐标|像素|边框|列|行|数据|格式)|组合拳|心智占领|顶层设计|生态圈|协同效应|全方位|深耕|链路|打法|痛点|矩阵/g,
    label: { zh: '职场/商业空洞套话', en: 'Corporate buzzword' },
    reason: {
      zh: '抽象套话掩盖了具体动作或论据，读者看完记不住到底做了什么。',
      en: 'Abstract jargon hides concrete meaning.',
    },
    suggestion: { zh: '换成大白话动词，或直接用具体数字与结果说话。', en: 'Replace with a plain verb or concrete metric.' },
  },
  {
    id: 'buzzword-hype-zh',
    type: 'buzzword',
    optionKey: 'plainWords',
    pattern:
      /颠覆性|璀璨|宏伟画卷|交响曲|时代浪潮|焕发(?:出)?(?:新的)?生机|不可磨灭|至关重要|举足轻重|不言而喻|前所未有|革命性|里程碑式|神仙工作流|打开新世界的大门|闭眼冲|早用早享受|错过真的拍大腿|神器|天花板|家人们谁懂啊[！!。]*|真的挖到宝了[！!。]*|极佳体验之外的小插曲/g,
    label: { zh: '夸张/抒情大词', en: 'Hype cliché' },
    reason: {
      zh: 'AI 高频堆砌的浮夸或网感口号，容易让读者产生廉价感。',
      en: 'Overheated AI cliché that lowers credibility.',
    },
    suggestion: { zh: '删掉浮夸形容词，或改用具体事实数字说话。', en: 'Swap for plain words or concrete facts.' },
  },
  {
    id: 'buzzword-en',
    type: 'buzzword',
    optionKey: 'plainWords',
    pattern:
      /\b(?:delv(?:e|ed|ing)(?: into)?|tapestry|synerg(?:y|istic)|game[- ]chang(?:er|ing)|paradigm shift|unlock(?:s|ed|ing)? (?:your |the )?(?:full )?potential|testament to|vibrant|ever[- ]evolving|quiet luxury|relentless connectivity|navigating shifting priorities|building momentum toward|dynamic and eventful quarter|collective effort across departments|position us thoughtfully|demonstrate solid momentum|holistic mindset|continuous optimization across the entire stack|quiet architect of|outside your comfort zone|progress beats perfection|paving the way for future research|our findings underscore|exhibit remarkable capabilities across diverse|robust(?!\s+(?:coffee|tea|wine|beer|espresso|roast|flavor|aroma|broth|cheese|taste|brew))|pivotal|crucial|seamlessly|multifaceted|holistic|groundbreaking|revolutionary|leverage(?:d|s|ing)?|utiliz(?:e|ed|es|ing)|elevat(?:e|es|ed|ing)|navigate the (?:complex )?landscape|rich landscape|underscore(?:s|d)? the importance|paramount|foster(?:s|ed|ing)?|cutting[- ]edge|realm)\b/gi,
    label: { zh: '英文 AI 高频大词', en: 'AI buzzword' },
    reason: {
      zh: '典型英文 AI 腔高频词、汇报腔或 LinkedIn 鸡汤套话。',
      en: 'High-frequency AI, corporate, or LinkedIn cliché.',
    },
    suggestion: { zh: '换成平实日常词，保留具体事实和数字。', en: 'Swap for simpler, concrete everyday words.' },
  },

  // ================= THROAT-CLEARING (过渡水词) =================
  {
    id: 'filler-zh',
    type: 'throat_clearing',
    optionKey: 'cutFillers',
    pattern:
      /在当今(?:这个)?(?:(?:快速发展的|瞬息万变的|信息爆炸的|数字化|互联网|AI)[的]?[ \t]*){1,3}(?:时代|社会|背景)下?[，,][ \t]*|在这个被[^，。\n]{1,12}重塑的时代[，,][ \t]*|随着(?:科技|互联网|AI|社会)?的(?:飞速|不断|快速)发展[，,][ \t]*|首先[，,]?[ \t]*请允许我为这次[^。！!\n]{0,40}致以最诚挚的歉意[。！!]?[ \t]*|我们已第一时间为您加急核实[。！!]?[ \t]*|针对这一挑战[，,][ \t]*|经过内部极为审慎的评估[，,]|出于对最终交付质量与系统稳定性的高度负责[，,]|值得注意的是[，,][ \t]*|需要指出的是[，,][ \t]*|不可否认的是[，,][ \t]*|显而易见的是?[，,][ \t]*|毋庸置疑[，,][ \t]*|众所周知[，,][ \t]*|事实上[，,][ \t]*|本质上(?:来说)?[，,][ \t]*|从某种意义上(?:来说|讲)?[，,][ \t]*|换句话说[，,][ \t]*|正如前文所述[，,][ \t]*|此外[，,][ \t]*|不仅如此[，,][ \t]*|与此同时[，,][ \t]*|更重要的是[，,]?[ \t]*/g,
    label: { zh: '冗余过渡/水词', en: 'Filler transition' },
    reason: {
      zh: '纯属清嗓子废话或模板道歉铺垫，删除后节奏更干脆。',
      en: 'Throat-clearing phrase that adds words without meaning.',
    },
    suggestion: { zh: '直接删去，让前后句自然衔接。', en: 'Cut it and let the next clause lead.' },
  },
  {
    id: 'filler-en',
    type: 'throat_clearing',
    optionKey: 'cutFillers',
    pattern:
      /\bin today's (?:(?:fast[- ]paced|ever[- ]changing|rapidly[- ]changing|digital|modern)(?:,[ \t]*|[ \t]+)){1,3}(?:world|landscape|era)[,][ \t]*|\bin an era defined by [^,.\n]{2,32}[,][ \t]*|\bit is widely acknowledged that[ \t]+|\bbut here's what nobody tells you[:.]?[ \t]*|\bfast forward to[ \t]+|\bas we wrap up a [^,.\n]{2,40} quarter[,][ \t]*|\bmoving (?:steadily )?forward[,][ \t]*|\bi am pleased to share that[ \t]+|\bi just wanted to (?:gently )?(?:circle back|touch base|check in)(?: and (?:circle back|touch base))?[ \t]*|\bi[ \t]+completely understand how (?:remarkably |incredibly )?busy things can get[^,.\n]{0,30}[,][ \t]*(?:so[ \t]+)?|\bwhenever you have a spare moment[,][ \t]*|\bi would greatly appreciate[ \t]+|\bit is (?:worth|important|crucial|essential) (?:noting|to (?:note|remember|mention)) that[ \t]+|\bneedless to say[,][ \t]*|\bit goes without saying(?: that)?[, ]*|\bas mentioned (?:earlier|above)[,][ \t]*|\bin other words[,][ \t]*|\binterestingly enough[,][ \t]*|\bmoreover[,][ \t]*|\bfurthermore[,][ \t]*|\badditionally[,][ \t]*|\bin order to\b|\bdue to the fact that\b/gi,
    label: { zh: '英文清嗓子水词', en: 'Filler phrase' },
    reason: {
      zh: '空转过渡或客套垫词，压缩后阅读更顺畅。',
      en: 'Padding that slows reading without adding clarity.',
    },
    suggestion: { zh: '删除或简化（如 in order to → to）。', en: 'Cut or tighten (e.g., “in order to” → “to”).' },
  },

  // ================= HEDGING / FENCE-SITTING (和稀泥) =================
  {
    id: 'hedge-zh',
    type: 'hedging',
    optionKey: 'cutHedging',
    pattern:
      /仁者见仁(?:[，,]?智者见智)?[，,。]?|视具体情况而定[，,。]?|这(?:本身)?是一个(?:非常|很)?(?:复杂|多元|值得探讨)的(?:话题|问题)[，,。]?|其实很难用简单的[“"]好[”"]或[“"]坏[”"]来一概而论[，,。]?|既不是万能的解药[，,]?也不是洪水猛兽|真正起决定作用的[，,]?往往取决于|各有(?:各的|其)?利弊[，,。]?|或许在某种程度上|在很大程度上|不得不说[，,]?|老实说[，,]?|坦率地讲[，,]?/g,
    label: { zh: '和稀泥/过度缓冲', en: 'Fence-sitting hedge' },
    reason: {
      zh: '两边讨好、不敢表态的“端水腔”，降低观点锐度与可读性。',
      en: 'Non-committal hedging softens your point into bland neutrality.',
    },
    suggestion: { zh: '删去端水句，直接写清你倾向的判断与前提。', en: 'Cut the hedge and state your actual stance plainly.' },
  },
  {
    id: 'hedge-en',
    type: 'hedging',
    optionKey: 'cutHedging',
    pattern:
      /\bit's a (?:(?:complex|nuanced|multifaceted)(?:,[ \t]*|[ \t]+and[ \t]+|[ \t]+)){1,2}(?:topic|issue|question)(?: with no (?:easy|simple) answer)?[.,]?[ \t]*|\bon the one hand[, ]*|\bon the other hand[, ]*|\bthere are (?:both )?pros and cons(?: to consider)?[.,]?[ \t]*|(?:,?[ \t]*and[ \t]+)?\bit (?:ultimately )?depends on (?:your|the) (?:specific )?(?:situation|needs|context)[.,]?[ \t]*|\bto some extent[, ]*|\barguably[, ]*|\bit's worth considering that[ \t]+|\bhere's the thing[:.,]?[ \t]*/gi,
    label: { zh: '英文和稀泥缓冲', en: 'Hedging phrase' },
    reason: {
      zh: '典型 AI 端水句式，读者看完依然不知道你的结论。',
      en: 'Fence-sitting fluff weakens conviction and slows the reader.',
    },
    suggestion: { zh: '删掉缓冲词，直接亮明判断与依据。', en: 'State your take directly instead of balancing endlessly.' },
  },

  // ================= MECHANICAL STRUCTURE (机械排版/AI腔) =================
  {
    id: 'mech-bold-label',
    type: 'mechanical_structure',
    optionKey: 'stripFormatting',
    pattern: /\*\*([^*\n]{1,32})[：:]\*\*|\*\*([^*\n]{1,32})\*\*[：:]/g,
    label: { zh: '机械加粗小标题', en: 'Bold-label pattern' },
    reason: {
      zh: 'AI 特别喜欢用「**关键词：**」或「**关键词**：」罗列要点，放在正文里显得机械。',
      en: 'Overused “**Label:**” formatting screams automated listicle output.',
    },
    suggestion: { zh: '去掉加粗星号，让重点自然融入句子中。', en: 'Remove markdown bold stars and let prose carry emphasis.' },
  },
  {
    id: 'mech-emoji-spam',
    type: 'mechanical_structure',
    optionKey: 'stripFormatting',
    pattern: /[🚀✨💡✅🎯🔥⭐️🌟📌🎉👉]+/g,
    label: { zh: '装饰性 Emoji', en: 'Decorative emoji' },
    reason: {
      zh: '在正文或汇报中成串撒 Emoji 会显得轻浮且充满模板味。',
      en: 'Sprinkled stock emojis make serious prose feel generated.',
    },
    suggestion: { zh: '去掉装饰性 Emoji，用清晰句意吸引注意力。', en: 'Strip decorative emojis for a calmer, human tone.' },
  },
  {
    id: 'mech-contrast-zh',
    type: 'mechanical_structure',
    optionKey: 'plainWords',
    pattern: /(?:不是|从来不属于)([^，。；\n]{2,18})[，,———]?(?:而是|而属于)/g,
    minMatches: 2,
    label: { zh: '高频“不是…而是”', en: 'Overused contrast frame' },
    reason: {
      zh: '单用一次自然，但同段连用会形成明显的 AI 排比腔。',
      en: 'Repeated “not X, but Y” framing is a strong AI rhythm tell.',
    },
    suggestion: { zh: '保留最关键一处，其余改为正面直陈。', en: 'Keep at most one; state the other claims directly.' },
  },
  {
    id: 'mech-contrast-en',
    type: 'mechanical_structure',
    optionKey: 'plainWords',
    pattern:
      /\bnot merely [^,.;\n]{2,35},[ \t]*but\b|\bdoesn't (?:just|merely) [^,.;\n]{2,35},[ \t]*but\b|\bhasn't just [^,.;\n]{2,35};[ \t]*it has fundamentally\b|\bisn't just (?:a|an) [^,.;\n]{2,20},[ \t]*it's (?:a|an) (?:mindset|culture|philosophy|movement|way of life)\b|\bisn't the opposite of [^;.,\n]{2,20};[ \t]*it's the\b/gi,
    label: { zh: '英文排比对比腔', en: 'Synthetic contrast cadence' },
    reason: {
      zh: '高频 “not merely X, but Y” / “isn’t just X, it’s Y” 是经典英文 AI 句式。',
      en: 'Predictable contrast cadence reads synthetic.',
    },
    suggestion: { zh: '直接正面写出真正重要的观点。', en: 'Try stating the positive point directly.' },
  },
  {
    id: 'mech-emdash-en',
    type: 'mechanical_structure',
    optionKey: 'stripFormatting',
    pattern: /[ \t]*(?:——|—)[ \t]*/g,
    minMatches: 1,
    label: { zh: '过多破折号', en: 'Excessive em-dash' },
    reason: { zh: '密集破折号会打断自然呼吸节奏。', en: 'Frequent dashes break natural cadence.' },
    suggestion: { zh: '按语义改为逗号或句号。', en: 'Replace with a comma or period.' },
  },
];

const BULLET_LINE_REGEX = /^[ \t]*(?:[-*•]|\d+[.)、])[ \t]+/;

export function isFormalLegalSpec(text: string): boolean {
  return /\b(?:section\s+\d|business days|calendar month|pursuant to|effective on|must submit|contractor)\b/i.test(text);
}

export function runSlopLint(
  input: string,
  mode: ContentMode = 'article',
  uiLocale: Locale = 'zh',
  options: CleanOptions = DEFAULT_CLEAN_OPTIONS,
): SlopHint[] {
  const text = input.trim();
  if (!text) return [];

  const textLocale = detectTextLocale(text, uiLocale);
  const scanText = maskProtectedSpans(text);
  const formalSpec = isFormalLegalSpec(text);
  const hints: SlopHint[] = [];
  const usedRanges: Array<[number, number]> = [];
  const overlaps = (start: number, end: number) =>
    usedRanges.some(([s, e]) => start < e && end > s);

  for (const rule of SLOP_RULES) {
    if (!options[rule.optionKey]) continue;
    rule.pattern.lastIndex = 0;
    const candidates: Array<{ start: number; end: number; rawSlice: string }> = [];
    let match: RegExpExecArray | null;
    while ((match = rule.pattern.exec(scanText)) !== null) {
      if (match[0].length === 0) {
        rule.pattern.lastIndex++;
        continue;
      }
      const start = match.index;
      const end = start + match[0].length;
      if (overlaps(start, end)) continue;
      const rawSlice = text.slice(start, end).trim();

      // Standard single formal connective ("Furthermore,") is natural in legal/technical specs
      if (
        formalSpec &&
        rule.id === 'filler-en' &&
        /^(?:furthermore|additionally|moreover),?$/i.test(rawSlice)
      ) {
        continue;
      }

      candidates.push({ start, end, rawSlice });
    }

    if (rule.minMatches && candidates.length < rule.minMatches) continue;
    // Allow balanced parenthetical em-dash pair (<= 2) in casual or formal specs unless it's contrast/AI cadence
    if (
      rule.id === 'mech-emdash-en' &&
      candidates.length <= 2 &&
      (mode === 'casual' || formalSpec)
    ) {
      continue;
    }

    for (const c of candidates) {
      usedRanges.push([c.start, c.end]);
      hints.push({
        id: `${rule.id}-${c.start}`,
        ruleId: rule.id,
        type: rule.type,
        label: c.rawSlice.slice(0, 22) || rule.label[textLocale],
        quote: c.rawSlice,
        reason: rule.reason[textLocale],
        suggestion: rule.suggestion[textLocale],
        start: c.start,
        end: c.end,
      });
    }
  }

  // Flag multi-line bullet lists in prose modes (or bold-labeled bullet stacks in casual/social replies)
  const bulletLines = text
    .split(/\r?\n/)
    .filter((line) => BULLET_LINE_REGEX.test(line)).length;
  const hasBoldBullets = (text.match(/^[ \t]*(?:[-*•]|\d+[.)、])[ \t]+\*\*[^*\n]{1,32}\*\*/gm) ?? []).length >= 2;
  if (
    bulletLines >= 2 &&
    (options.mergeToProse || mode === 'article' || mode === 'opinion' || mode === 'email' || hasBoldBullets)
  ) {
    hints.push({
      id: 'mech-bullet-prose',
      ruleId: 'mech-bullet-prose',
      type: 'mechanical_structure',
      label: textLocale === 'en' ? `${bulletLines} list lines` : `${bulletLines} 行机械列表`,
      quote: null,
      reason:
        textLocale === 'en'
          ? 'Essays, emails, and short replies read more naturally as connected paragraphs than bold bullet stacks.'
          : '专栏、邮件与简单回复拆成一串加粗项目符号会显得生硬，更像 AI 提纲。',
      suggestion:
        textLocale === 'en'
          ? 'Toggle “Unwrap lists to prose” or weave points into flowing sentences.'
          : '开启「清单还原自然段」或合写为连贯段落。',
    });
  }

  const stats = computeReadability(text, textLocale);
  const longLimit = textLocale === 'en' ? 32 : 68;
  if (stats.sentences >= 2 && stats.avgSentenceLength > longLimit) {
    hints.push({
      id: 'readability-long-sentences',
      ruleId: 'readability-long-sentences',
      type: 'throat_clearing',
      label:
        textLocale === 'en'
          ? `Long avg (${stats.avgSentenceLength}w)`
          : `长句偏密 (均${stats.avgSentenceLength}字)`,
      quote: null,
      reason:
        textLocale === 'en'
          ? 'Dense long sentences strain human readers; mix short punches in.'
          : '平均句长偏高，读起来容易喘不过气，建议长短句交替。',
      suggestion:
        textLocale === 'en'
          ? 'Break long clauses with periods for cleaner rhythm.'
          : '在转折处断句，适当切出短句。',
    });
  }

  return hints;
}

/**
 * Computes Human Voice / Readability score (0–100). Higher = more natural, concise, human.
 */
export function computeHumanScore(input: string, hints: SlopHint[]): number {
  const text = input.trim();
  if (!text) return 0;

  let score = 98;
  const penalties: Record<IssueType, number> = {
    ai_framing: 14,
    buzzword: 7,
    throat_clearing: 6,
    hedging: 9,
    mechanical_structure: 6,
  };

  for (const h of hints) {
    score -= penalties[h.type];
  }

  if (text.length > 0 && hints.length >= 4) {
    const density = hints.length / Math.max(1, text.length / 60);
    if (density > 1.2) score -= Math.round((density - 1.2) * 8);
  }

  return Math.max(12, Math.min(99, Math.round(score)));
}
