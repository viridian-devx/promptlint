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
    pattern: /(?:(?:好的|当然可以|没问题|当然|我很乐意)[！!，,。]*\s*)+(?:这是一个(?:非常|很)?好的(?:问题|提议|想法)[！!。]*\s*)?(?:(?:下面|以下)(?:是|为|我)(?:你|您)?(?:一封|一篇|一段|一份|一个)?(?:为|给)?(?:你|您)?(?:准备|生成|整理|撰写|润色|提供|总结)?的?[^：:\n]{0,28}[：:]\s*)?|(?:下面|以下)(?:是|为|我)(?:你|您)?(?:一封|一篇|一段|一份|一个)?(?:为|给)?(?:你|您)?(?:准备|生成|整理|撰写|润色|提供|总结)?的?[^：:\n]{0,28}[：:]\s*|这是一个(?:非常|很)?好的(?:问题|提议|想法)[！!。]*/g,
    label: { zh: 'AI 开场客套', en: 'AI preamble' },
    reason: {
      zh: '典型的聊天机器人开场白，放在正文里会立刻暴露 AI 痕迹。',
      en: 'Classic chatbot opener that reads artificial in published prose.',
    },
    suggestion: { zh: '直接删去，第一句就进主题。', en: 'Delete it and open directly with your point.' },
  },
  {
    id: 'framing-close-zh',
    type: 'ai_framing',
    optionKey: 'cutFraming',
    pattern: /希望(?:这(?:篇|个|些|份)?(?:内容|回答|文章|建议|邮件|回复)?)?(?:能)?(?:帮到|对)(?:你|您)(?:有所帮助|有帮助|有用)?[！!。]*\s*(?:如果(?:你|您)?还有(?:任何|其他)?(?:问题|疑问|需要)[，,。]?(?:请)?随时(?:告诉我|提问|联系我)[！!。]*)?|(?:如果)?(?:你|您)还有(?:任何|其他)?(?:问题|疑问)[，,。]?(?:请)?随时(?:告诉我|联系我)[！!。]*|如有(?:任何)?疑问[，,]?欢迎随时交流[！!。]*|希望这封邮件一切安好[，,。！!]*/g,
    label: { zh: 'AI 结尾套话', en: 'AI sign-off' },
    reason: {
      zh: '客服式收尾削弱文章收束感，属于高频 AI 尾缀。',
      en: 'Assistant sign-offs weaken the ending of human writing.',
    },
    suggestion: { zh: '直接删掉，让最后一句观点自然收尾。', en: 'Remove it so your final sentence lands cleanly.' },
  },
  {
    id: 'framing-open-en',
    type: 'ai_framing',
    optionKey: 'cutFraming',
    pattern: /^(?:(?:certainly|sure|of course|absolutely|great question|that's a (?:very |really )?(?:great|insightful|good) (?:question|point))[!,.]*\s*)+(?:here(?:'s| is| are) (?:a |the |your |an )?[^:\n]{0,48}[:.]\s*)?|\bi hope this email finds you well[.,!]*\s*/gim,
    label: { zh: '英文 AI 开场白', en: 'AI preamble' },
    reason: { zh: '常见 AI 客套开场，读起来像机器生成。', en: 'Recognizable chatbot opener that delays the real point.' },
    suggestion: { zh: '删去开场客套，直入第一句观点。', en: 'Cut it and open with your actual sentence.' },
  },
  {
    id: 'framing-close-en',
    type: 'ai_framing',
    optionKey: 'cutFraming',
    pattern: /(?:i hope this helps[!.]*\s*)?(?:(?:please )?let me know|feel free to reach out) if you (?:have any (?:other |further )?questions|need anything else)[!.]*|i hope this helps[!.]*/gi,
    label: { zh: '英文 AI 结尾', en: 'AI sign-off' },
    reason: { zh: '典型助手式收尾套话。', en: 'Generic assistant sign-off with zero reader value.' },
    suggestion: { zh: '删除收尾套话。', en: 'Delete the closing filler.' },
  },
  {
    id: 'framing-summary-zh',
    type: 'ai_framing',
    optionKey: 'cutFraming',
    pattern: /(?:总而言之|综上所述|归根结底|简而言之|总的来说)[，,]\s*/g,
    label: { zh: '八股总结词', en: 'Formulaic wrap-up' },
    reason: { zh: '生硬的八股转场，删掉后衔接更自然利落。', en: 'Formulaic transition; cutting it sharpens the conclusion.' },
    suggestion: { zh: '直接陈述结论，不必加总结帽词。', en: 'State the takeaway directly without the wrapper.' },
  },
  {
    id: 'framing-summary-en',
    type: 'ai_framing',
    optionKey: 'cutFraming',
    pattern: /\b(?:in conclusion|to summarize|all in all|in summary|ultimately, at the end of the day|at the end of the day)[,]\s*/gi,
    label: { zh: '英文八股总结', en: 'Formulaic wrap-up' },
    reason: { zh: '常见作文式收尾过渡词。', en: 'Overused summary crutch that signals automated writing.' },
    suggestion: { zh: '直接写出核心结论。', en: 'Cut it and state the conclusion directly.' },
  },

  // ================= BUZZWORDS (空洞大词) =================
  {
    id: 'buzzword-corp-zh',
    type: 'buzzword',
    optionKey: 'plainWords',
    pattern: /赋能|抓手|闭环|降本增效|颗粒度|对齐|组合拳|心智占领|顶层设计|生态圈|协同效应|全方位|深耕|链路|打法|痛点|矩阵/g,
    label: { zh: '职场空洞黑话', en: 'Corporate buzzword' },
    reason: {
      zh: '抽象黑话掩盖了具体动作，读者看完记不住到底做了什么。',
      en: 'Abstract jargon hides concrete meaning.',
    },
    suggestion: { zh: '换成大白话动词（如“帮助 / 切入点 / 完整流程 / 配合”）。', en: 'Replace with a plain verb or specific noun.' },
  },
  {
    id: 'buzzword-hype-zh',
    type: 'buzzword',
    optionKey: 'plainWords',
    pattern: /颠覆性|璀璨|宏伟画卷|交响曲|时代浪潮|焕发(?:出)?(?:新的)?生机|不可磨灭|至关重要|举足轻重|不言而喻|前所未有|革命性|里程碑式|神器|天花板|家人们谁懂啊[！!。]*/g,
    label: { zh: '夸张/抒情大词', en: 'Hype cliché' },
    reason: {
      zh: 'AI 高频堆砌的浮夸修饰词，容易让读者产生廉价感。',
      en: 'Overheated AI cliché that lowers credibility.',
    },
    suggestion: { zh: '删掉浮夸形容词，或改用具体事实数字说话。', en: 'Swap for plain words or concrete facts.' },
  },
  {
    id: 'buzzword-en',
    type: 'buzzword',
    optionKey: 'plainWords',
    pattern: /\b(?:delv(?:e|ed|ing)(?: into)?|tapestry|synerg(?:y|istic)|game[- ]chang(?:er|ing)|paradigm shift|unlock(?:s|ed|ing)? (?:your|the) (?:full )?potential|testament to|vibrant|ever[- ]evolving|robust|pivotal|crucial|seamlessly|multifaceted|holistic|groundbreaking|revolutionary|leverage(?:d|s|ing)?|utiliz(?:e|ed|es|ing)|elevat(?:e|es|ed|ing)|navigate the (?:complex )?landscape|rich landscape|underscore(?:s|d)? the importance|paramount|foster(?:s|ed|ing)?|cutting[- ]edge|realm)\b/gi,
    label: { zh: '英文 AI 高频大词', en: 'AI buzzword' },
    reason: {
      zh: '典型英文 AI 腔高频词（delve / tapestry / leverage 等）。',
      en: 'High-frequency AI cliché that feels inflated and synthetic.',
    },
    suggestion: { zh: '换成平实日常词（explore / use / key / reliable / smoothly）。', en: 'Swap for simpler, concrete everyday words.' },
  },

  // ================= THROAT-CLEARING (过渡水词) =================
  {
    id: 'filler-zh',
    type: 'throat_clearing',
    optionKey: 'cutFillers',
    pattern: /在当今(?:这个)?(?:(?:快速发展的|瞬息万变的|信息爆炸的|数字化|互联网|AI)[的]?\s*){1,3}(?:时代|社会|背景)下?[，,]\s*|随着(?:科技|互联网|AI|社会)?的(?:飞速|不断|快速)发展[，,]\s*|值得注意的是[，,]\s*|需要指出的是[，,]\s*|不可否认的是[，,]\s*|显而易见的是?[，,]\s*|毋庸置疑[，,]\s*|众所周知[，,]\s*|事实上[，,]\s*|本质上(?:来说)?[，,]\s*|从某种意义上(?:来说|讲)?[，,]\s*|换句话说[，,]\s*|正如前文所述[，,]\s*|此外[，,]\s*|不仅如此[，,]\s*|与此同时[，,]\s*|更重要的是[，,]?\s*/g,
    label: { zh: '冗余过渡/水词', en: 'Filler transition' },
    reason: {
      zh: '纯属清嗓子废话，删除后不损失任何信息量，节奏更干脆。',
      en: 'Throat-clearing phrase that adds words without meaning.',
    },
    suggestion: { zh: '直接删去，让前后句自然衔接。', en: 'Cut it and let the next clause lead.' },
  },
  {
    id: 'filler-en',
    type: 'throat_clearing',
    optionKey: 'cutFillers',
    pattern: /\bin today's (?:(?:fast[- ]paced|ever[- ]changing|rapidly[- ]changing|digital|modern)(?:,\s*|\s+)){1,3}(?:world|landscape|era)[,]\s*|\bit is (?:worth|important|crucial|essential) (?:noting|to (?:note|remember|mention)) that\s+|\bneedless to say[,]\s*|\bit goes without saying(?: that)?[, ]*|\bas mentioned (?:earlier|above)[,]\s*|\bin other words[,]\s*|\binterestingly enough[,]\s*|\bmoreover[,]\s*|\bfurthermore[,]\s*|\badditionally[,]\s*|\bin order to\b|\bdue to the fact that\b|\bmoving forward[,]\s*/gi,
    label: { zh: '英文清嗓子水词', en: 'Filler phrase' },
    reason: {
      zh: '空转过渡或冗长短语，压缩后阅读更顺畅。',
      en: 'Padding that slows reading without adding clarity.',
    },
    suggestion: { zh: '删除或简化（如 in order to → to）。', en: 'Cut or tighten (e.g., “in order to” → “to”).' },
  },

  // ================= HEDGING / FENCE-SITTING (和稀泥) =================
  {
    id: 'hedge-zh',
    type: 'hedging',
    optionKey: 'cutHedging',
    pattern: /仁者见仁(?:[，,]?智者见智)?[，,。]?|视具体情况而定[，,。]?|这(?:本身)?是一个(?:非常|很)?(?:复杂|多元|值得探讨)的(?:话题|问题)[，,。]?|各有(?:各的|其)?利弊[，,。]?|或许在某种程度上|在很大程度上|不得不说[，,]?|老实说[，,]?|坦率地讲[，,]?/g,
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
    pattern: /\bit's a (?:(?:complex|nuanced|multifaceted)(?:,\s*|\s+and\s+|\s+)){1,2}(?:topic|issue|question)(?: with no (?:easy|simple) answer)?[.,]?\s*|\bon the one hand[, ]*|\bon the other hand[, ]*|\bthere are (?:both )?pros and cons(?: to consider)?[.,]?\s*|(?:,?\s*and\s+)?\bit (?:ultimately )?depends on (?:your|the) (?:specific )?(?:situation|needs|context)[.,]?\s*|\bto some extent[, ]*|\barguably[, ]*|\bit's worth considering that\s+|\bhere's the thing[:.,]?\s*/gi,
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
    pattern: /\*\*([^*\n]{1,22})[：:]\*\*/g,
    label: { zh: '机械加粗小标题', en: 'Bold-label pattern' },
    reason: {
      zh: 'AI 特别喜欢用「**关键词：**」罗列段落，放在专栏或邮件里显得很机械。',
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
    pattern: /不是([^，。；\n]{2,14})[，,]?而是/g,
    label: { zh: '高频“不是…而是”', en: 'Overused contrast frame' },
    reason: {
      zh: '偶用有力，频繁出现会形成非常明显的 AI 排比腔。',
      en: 'Repetitive “not X, but Y” framing is a major AI rhythm tell.',
    },
    suggestion: { zh: '直接正面说出核心判断即可。', en: 'Check whether stating the positive claim alone reads cleaner.' },
  },
  {
    id: 'mech-emdash-en',
    type: 'mechanical_structure',
    optionKey: 'stripFormatting',
    pattern: /\s*(?:——|—)\s*/g,
    label: { zh: '过多破折号', en: 'Excessive em-dash' },
    reason: { zh: '密集破折号会打断中文自然呼吸节奏。', en: 'Frequent dashes break natural cadence.' },
    suggestion: { zh: '按语义改为逗号或句号。', en: 'Replace with a comma or period.' },
  },
];

const BULLET_LINE_REGEX = /^\s*(?:[-*•]|\d+[.)、])\s+/;

export function runSlopLint(
  input: string,
  _mode: ContentMode = 'article',
  uiLocale: Locale = 'zh',
  options: CleanOptions = DEFAULT_CLEAN_OPTIONS,
): SlopHint[] {
  const text = input.trim();
  if (!text) return [];

  const textLocale = detectTextLocale(text, uiLocale);
  const scanText = maskProtectedSpans(text);
  const hints: SlopHint[] = [];
  const usedRanges: Array<[number, number]> = [];
  const overlaps = (start: number, end: number) =>
    usedRanges.some(([s, e]) => start < e && end > s);

  for (const rule of SLOP_RULES) {
    if (!options[rule.optionKey]) continue;
    rule.pattern.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = rule.pattern.exec(scanText)) !== null) {
      if (match[0].length === 0) {
        rule.pattern.lastIndex++;
        continue;
      }
      const start = match.index;
      const end = start + match[0].length;
      if (overlaps(start, end)) continue;

      usedRanges.push([start, end]);
      const rawSlice = text.slice(start, end).trim();
      hints.push({
        id: `${rule.id}-${start}`,
        ruleId: rule.id,
        type: rule.type,
        label: rawSlice.slice(0, 22) || rule.label[textLocale],
        quote: rawSlice,
        reason: rule.reason[textLocale],
        suggestion: rule.suggestion[textLocale],
        start,
        end,
      });
    }
  }

  // Flag multi-line bullet lists in human prose modes (essay / opinion / email)
  if (
    options.mergeToProse ||
    (_mode === 'article' || _mode === 'opinion' || _mode === 'email')
  ) {
    const bulletLines = text
      .split(/\r?\n/)
      .filter((line) => BULLET_LINE_REGEX.test(line)).length;
    if (bulletLines >= 2) {
      hints.push({
        id: 'mech-bullet-prose',
        ruleId: 'mech-bullet-prose',
        type: 'mechanical_structure',
        label: textLocale === 'en' ? `${bulletLines} list lines` : `${bulletLines} 行机械列表`,
        quote: null,
        reason:
          textLocale === 'en'
            ? 'Essays, op-eds, and emails read more naturally as connected paragraphs than bullet stacks.'
            : '专栏、评论与邮件拆成一串项目符号会显得生硬，更像 AI 提纲。',
        suggestion:
          textLocale === 'en'
            ? 'Toggle “Unwrap lists to prose” or weave points into flowing sentences.'
            : '开启「清单还原自然段」或合写为连贯段落。',
      });
    }
  }

  // Flag overly long breathless sentences (readability issue)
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

  // Slight extra penalty when slop density is high relative to total length
  if (text.length > 0 && hints.length >= 4) {
    const density = hints.length / Math.max(1, text.length / 60);
    if (density > 1.2) score -= Math.round((density - 1.2) * 8);
  }

  return Math.max(12, Math.min(99, Math.round(score)));
}
