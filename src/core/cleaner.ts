import { detectTextLocale } from './i18n';
import { maskProtectedSpans } from './mask';
import { buildSystemPrompt, buildUserPrompt } from './prompts';
import { computeHumanScore, isFormalLegalSpec, runSlopLint } from './rules';
import {
  DEFAULT_CLEAN_OPTIONS,
  type CleanOptions,
  type CleanResult,
  type ContentMode,
  type Locale,
  type SlopHint,
  type TextIssue,
} from './types';

interface RewriteRule {
  pattern: RegExp;
  replacement: string;
  optionKey: keyof CleanOptions;
  tier: 'light' | 'full';
  skipInFormalSpec?: boolean;
}

const REWRITE_RULES: RewriteRule[] = [
  // ---- Framing (both light & full) ----
  {
    pattern:
      /(?:(?:好的|当然可以|没问题|当然|我很乐意)[！!，,。]*[ \t]*)+(?:这是一个(?:非常|很)?好的(?:问题|提议|想法)[！!。]*[ \t]*)?(?:(?:下面|以下)(?:是|为|我)(?:你|您)?(?:一封|一篇|一段|一份|一个)?(?:为|给)?(?:你|您)?(?:准备|生成|整理|撰写|起草|润色|提供|总结)?(?:了)?[^：:\n]{0,60}[：:][ \t]*(?:\n+)?)?/g,
    replacement: '',
    optionKey: 'cutFraming',
    tier: 'light',
  },
  {
    pattern:
      /(?:下面|以下)(?:是|为|我)(?:你|您)?(?:一封|一篇|一段|一份|一个)?(?:为|给)?(?:你|您)?(?:准备|生成|整理|撰写|起草|润色|提供|总结)?(?:了)?[^：:\n]{0,60}[：:][ \t]*(?:\n+)?/g,
    replacement: '',
    optionKey: 'cutFraming',
    tier: 'light',
  },
  {
    pattern: /这是一个(?:非常|很)?好的(?:问题|提议|想法)[！!。]*[ \t]*|亲爱的用户[，,][ \t]*非常理解您此刻焦急的心情[！!，,。]?[ \t]*/g,
    replacement: '',
    optionKey: 'cutFraming',
    tier: 'light',
  },
  {
    pattern:
      /希望(?:这(?:篇|个|些|份)?(?:内容|回答|文章|建议|邮件|回复)?)?(?:能)?(?:帮到|对)(?:你|您)(?:有所帮助|有帮助|有用)?[！!。]*[ \t]*(?:如果(?:你|您)?还有(?:任何|其他)?(?:问题|疑问|需要)[，,。]?(?:请)?随时(?:告诉我|提问|联系我)[！!。]*)?/g,
    replacement: '',
    optionKey: 'cutFraming',
    tier: 'light',
  },
  {
    pattern:
      /(?:如果)?(?:你|您)?还需要调整(?:语气|长度|风格|内容)[^！!。\n]{0,36}[！!。]?|(?:如有|如果(?:你|您)还有)(?:任何|其他)?(?:进一步)?(?:需要协助的地方|问题|疑问)[，,。]?(?:请)?随时(?:告诉我|联系(?:我们|我))[！!。]*|如有(?:任何)?疑问[，,]?欢迎随时交流[！!。]*|希望这封(?:邮件|信)一切安好[，,。！!]*|非常抱歉在这个节点打扰您[，,。]?[ \t]*(?:也)?|由此给您带来的(?:任何)?(?:潜在)?不便[，,]?我们深表歉意[，,。]?[ \t]*(?:也)?|(?:也)?期待您的宝贵回复[，,。]?|祝您生活愉快[！!。]?/g,
    replacement: '',
    optionKey: 'cutFraming',
    tier: 'light',
  },
  {
    pattern:
      /^(?:(?:certainly|sure(?: thing)?|of course|absolutely|great question|that's a (?:very |really )?(?:great|insightful|good) (?:question|point))[!,.]*[ \t]*)+(?:here(?:'s| is| are) (?:a |the |your |an )?[^:\n]{0,110}[:.][ \t]*(?:\n+)?)?/gim,
    replacement: '',
    optionKey: 'cutFraming',
    tier: 'light',
  },
  {
    pattern:
      /\bi (?:truly |sincerely )?hope this (?:email|message|note) finds you well(?: and [^.!?\n]{0,60})?[.,!]*[ \t]*/gi,
    replacement: '',
    optionKey: 'cutFraming',
    tier: 'light',
  },
  {
    pattern:
      /(?:i hope this helps[!.]*[ \t]*)?(?:(?:please )?let me know|feel free to reach out) if (?:you (?:have any (?:other |further )?questions|need anything else)|you'd like me to (?:make|adjust|tweak|rewrite)[^!.\n]{0,50})[!.]*|i hope this helps[!.]*|agree\?[ \t]*drop your thoughts below[!.]*/gi,
    replacement: '',
    optionKey: 'cutFraming',
    tier: 'light',
  },
  {
    pattern: /(?:总而言之|综上所述|归根结底|简而言之|总的来说|说到底)[，,][ \t]*/g,
    replacement: '',
    optionKey: 'cutFraming',
    tier: 'full',
  },
  {
    pattern: /\b(?:in conclusion|to summarize|all in all|in summary|ultimately|at the end of the day)[,][ \t]*/gi,
    replacement: '',
    optionKey: 'cutFraming',
    tier: 'full',
  },

  // ---- Formatting (light strips emojis & bold stars) ----
  {
    pattern: /[🚀✨💡✅🎯🔥⭐️🌟📌🎉👉]+/g,
    replacement: '',
    optionKey: 'stripFormatting',
    tier: 'light',
  },
  {
    pattern: /\*\*([^*\n]{1,36})\*\*/g,
    replacement: '$1',
    optionKey: 'stripFormatting',
    tier: 'light',
  },
  {
    pattern: /[ \t]*——[ \t]*/g,
    replacement: '，',
    optionKey: 'stripFormatting',
    tier: 'full',
  },
  {
    pattern: /[ \t]+—[ \t]+/g,
    replacement: ', ',
    optionKey: 'stripFormatting',
    tier: 'full',
  },

  // ---- Throat-clearing fillers ----
  {
    pattern:
      /在当今(?:这个)?(?:(?:快速发展的|瞬息万变的|信息爆炸的|数字化|互联网|AI)[的]?[ \t]*){1,3}(?:时代|社会|背景)下?[，,][ \t]*|在这个被[^，。\n]{1,12}重塑的时代[，,][ \t]*|随着(?:科技|互联网|AI|社会)?的(?:飞速|不断|快速)发展[，,][ \t]*/g,
    replacement: '',
    optionKey: 'cutFillers',
    tier: 'light',
  },
  {
    pattern: /不仅([^。！？\n]{2,20}[，,])[ \t]*更重要的是/g,
    replacement: '不仅$1也',
    optionKey: 'cutFillers',
    tier: 'full',
  },
  {
    pattern:
      /首先[，,]?[ \t]*请允许我为这次[^。！!\n]{0,40}致以最诚挚的歉意[。！!]?[ \t]*|我们已第一时间为您加急核实[。！!]?[ \t]*|针对这一挑战[，,][ \t]*|经过内部极为审慎的评估[，,]|出于对最终交付质量与系统稳定性的高度负责[，,]|值得注意的是[，,][ \t]*|需要指出的是[，,][ \t]*|不可否认的是[，,][ \t]*|显而易见的是?[，,][ \t]*|毋庸置疑[，,][ \t]*|众所周知[，,][ \t]*|事实上[，,][ \t]*|本质上(?:来说)?[，,][ \t]*|从某种意义上(?:来说|讲)?[，,][ \t]*|换句话说[，,][ \t]*|正如前文所述[，,][ \t]*|此外[，,][ \t]*|不仅如此[，,][ \t]*|与此同时[，,][ \t]*|更重要的是[，,]?[ \t]*/g,
    replacement: '',
    optionKey: 'cutFillers',
    tier: 'full',
  },
  {
    pattern:
      /\bin today's (?:(?:fast[- ]paced|ever[- ]changing|rapidly[- ]changing|digital|modern)(?:,[ \t]*|[ \t]+)){1,3}(?:world|landscape|era)[,][ \t]*|\bin an era defined by [^,.\n]{2,32}[,][ \t]*|\bit is widely acknowledged that[ \t]+|\bbut here's what nobody tells you[:.]?[ \t]*|\bfast forward to[ \t]+|\bas we wrap up a [^,.\n]{2,40} quarter[,][ \t]*/gi,
    replacement: '',
    optionKey: 'cutFillers',
    tier: 'light',
  },
  {
    pattern: /\bi just wanted to (?:gently )?(?:circle back|touch base|check in)(?: and (?:circle back|touch base))?[ \t]+regarding\b/gi,
    replacement: 'following up on',
    optionKey: 'cutFillers',
    tier: 'full',
  },
  {
    pattern:
      /\bi[ \t]+completely understand how (?:remarkably |incredibly )?busy things can get[^,.\n]{0,30}[,][ \t]*(?:so[ \t]+)?(?:whenever you have a spare moment[,][ \t]*)?(?:i would greatly appreciate[ \t]+)?([^.!?\n]{1,60})\./gi,
    replacement: 'Could you share $1?',
    optionKey: 'cutFillers',
    tier: 'full',
  },
  {
    pattern:
      /\bmoving (?:steadily )?forward[,][ \t]*|\bi am pleased to share that[ \t]+|\bwhenever you have a spare moment[,][ \t]*|\bi would greatly appreciate[ \t]+|\bit is (?:worth|important|crucial|essential) (?:noting|to (?:note|remember|mention)) that[ \t]+/gi,
    replacement: '',
    optionKey: 'cutFillers',
    tier: 'full',
  },
  {
    pattern: /\b(?:needless to say|it goes without saying(?: that)?|as mentioned (?:earlier|above)|in other words|interestingly enough)[,][ \t]*/gi,
    replacement: '',
    optionKey: 'cutFillers',
    tier: 'full',
  },
  {
    pattern: /\b(?:moreover|furthermore|additionally)[,][ \t]*/gi,
    replacement: '',
    optionKey: 'cutFillers',
    tier: 'full',
    skipInFormalSpec: true,
  },
  { pattern: /\bin order to\b/gi, replacement: 'to', optionKey: 'cutFillers', tier: 'full' },
  { pattern: /\bdue to the fact that\b/gi, replacement: 'because', optionKey: 'cutFillers', tier: 'full' },

  // ---- Hedging / fence-sitting ----
  {
    pattern:
      /仁者见仁(?:[，,]?智者见智)?[，,。]?|视具体情况而定[，,。]?|这(?:本身)?是一个(?:非常|很)?(?:复杂|多元|值得探讨)的(?:话题|问题)[，,。]?|其实很难用简单的[“"]好[”"]或[“"]坏[”"]来一概而论[，,。]?|各有(?:各的|其)?利弊[，,。]?/g,
    replacement: '',
    optionKey: 'cutHedging',
    tier: 'full',
  },
  {
    pattern: /或许在某种程度上|在很大程度上|不得不说[，,]?|老实说[，,]?|坦率地讲[，,]?/g,
    replacement: '',
    optionKey: 'cutHedging',
    tier: 'full',
  },
  {
    pattern:
      /\bit's a (?:(?:complex|nuanced|multifaceted)(?:,[ \t]*|[ \t]+and[ \t]+|[ \t]+)){1,2}(?:topic|issue|question)(?: with no (?:easy|simple) answer)?[.,]?[ \t]*/gi,
    replacement: '',
    optionKey: 'cutHedging',
    tier: 'full',
  },
  {
    pattern:
      /\bthere are (?:both )?pros and cons(?: to consider)?[.,]?[ \t]*|(?:,?[ \t]*and[ \t]+)?\bit (?:ultimately )?depends on (?:your|the) (?:specific )?(?:situation|needs|context)[.,]?[ \t]*/gi,
    replacement: '',
    optionKey: 'cutHedging',
    tier: 'full',
  },
  {
    pattern:
      /\b(?:on the one hand|on the other hand|to some extent|arguably)[, ]*|\bit's worth considering that[ \t]+|\bhere's the thing[:.,]?[ \t]*/gi,
    replacement: '',
    optionKey: 'cutHedging',
    tier: 'full',
  },

  // ---- Compound & single plain human replacements (Chinese) ----
  { pattern: /穿透表象看本质[，,]?/g, replacement: '', optionKey: 'plainWords', tier: 'full' },
  { pattern: /全面且深入的评估/g, replacement: '评估', optionKey: 'plainWords', tier: 'full' },
  { pattern: /奠定了坚实的?理论基础/g, replacement: '提供参考', optionKey: 'plainWords', tier: 'full' },
  { pattern: /充满挑战与机遇的周期/g, replacement: '阶段', optionKey: 'plainWords', tier: 'full' },
  { pattern: /始终保持高度协同/g, replacement: '配合紧密', optionKey: 'plainWords', tier: 'full' },
  { pattern: /稳步推进各项核心工作/g, replacement: '推进核心工作', optionKey: 'plainWords', tier: 'full' },
  { pattern: /为下一阶段的持续向好奠定了坚实基础/g, replacement: '打下基础', optionKey: 'plainWords', tier: 'full' },
  { pattern: /继续以结果为导向[，,]?/g, replacement: '继续盯紧结果，', optionKey: 'plainWords', tier: 'full' },
  { pattern: /在不断变化的市场环境中寻找确定性[，,]?/g, replacement: '', optionKey: 'plainWords', tier: 'full' },
  { pattern: /推动整体业务迈上新台阶/g, replacement: '把业务再往前推', optionKey: 'plainWords', tier: 'full' },
  { pattern: /以前所未有的速度/g, replacement: '迅速', optionKey: 'plainWords', tier: 'full' },
  { pattern: /以([^，。；\n]{1,10})为抓手/g, replacement: '围绕$1', optionKey: 'plainWords', tier: 'full' },
  { pattern: /全链路闭环/g, replacement: '完整流程', optionKey: 'plainWords', tier: 'full' },
  { pattern: /精细化颗粒度管理/g, replacement: '细化管理', optionKey: 'plainWords', tier: 'full' },
  { pattern: /颗粒度对齐/g, replacement: '细节确认', optionKey: 'plainWords', tier: 'full' },
  { pattern: /跨部门高效对齐/g, replacement: '跨部门沟通', optionKey: 'plainWords', tier: 'full' },
  { pattern: /深度赋能/g, replacement: '支持', optionKey: 'plainWords', tier: 'full' },
  { pattern: /持续深耕/g, replacement: '专注', optionKey: 'plainWords', tier: 'full' },
  { pattern: /打出组合拳/g, replacement: '推进配套动作', optionKey: 'plainWords', tier: 'full' },
  { pattern: /成功实现/g, replacement: '实现', optionKey: 'plainWords', tier: 'full' },
  { pattern: /下一步[，,]/g, replacement: '接下来，', optionKey: 'plainWords', tier: 'full' },
  { pattern: /在这场时代浪潮中/g, replacement: '在变化中', optionKey: 'plainWords', tier: 'full' },
  { pattern: /赋能/g, replacement: '帮助', optionKey: 'plainWords', tier: 'full' },
  { pattern: /抓手(?!卡扣|结构|夹具|机构|开关|把手|配件|螺母|螺丝|孔|槽|机械)/g, replacement: '重点', optionKey: 'plainWords', tier: 'full' },
  { pattern: /闭环(?!温控|控制|反馈|系统|电路|回路|电机|伺服|制冷|空调|管路)/g, replacement: '流程', optionKey: 'plainWords', tier: 'full' },
  { pattern: /降本增效/g, replacement: '降本提效', optionKey: 'plainWords', tier: 'full' },
  { pattern: /颗粒度/g, replacement: '细节', optionKey: 'plainWords', tier: 'full' },
  { pattern: /对齐(?!表格|文档|文字|排版|页面|图片|按钮|坐标|像素|边框|列|行|数据|格式)/g, replacement: '确认', optionKey: 'plainWords', tier: 'full' },
  { pattern: /组合拳/g, replacement: '配套做法', optionKey: 'plainWords', tier: 'full' },
  { pattern: /深耕/g, replacement: '专注', optionKey: 'plainWords', tier: 'full' },
  { pattern: /协同效应/g, replacement: '配合效果', optionKey: 'plainWords', tier: 'full' },
  { pattern: /顶层设计/g, replacement: '整体规划', optionKey: 'plainWords', tier: 'full' },
  { pattern: /生态圈/g, replacement: '生态', optionKey: 'plainWords', tier: 'full' },
  { pattern: /颠覆性|革命性/g, replacement: '明显', optionKey: 'plainWords', tier: 'full' },
  { pattern: /至关重要|举足轻重/g, replacement: '关键', optionKey: 'plainWords', tier: 'full' },
  { pattern: /前所未有/g, replacement: '少见', optionKey: 'plainWords', tier: 'full' },
  { pattern: /不言而喻/g, replacement: '明显', optionKey: 'plainWords', tier: 'full' },
  { pattern: /焕发(?:出)?(?:新的)?生机/g, replacement: '恢复活力', optionKey: 'plainWords', tier: 'full' },
  { pattern: /家人们谁懂啊[！!。]*|真的挖到宝了[！!。]*/g, replacement: '', optionKey: 'plainWords', tier: 'light' },
  { pattern: /简直是行业天花板[！!。]*|快来一起解锁无限可能吧[！!。]*|早用早享受[，,]?错过真的拍大腿[！!。]*/g, replacement: '', optionKey: 'plainWords', tier: 'full' },
  { pattern: /神仙工作流/g, replacement: '好用的流程', optionKey: 'plainWords', tier: 'full' },
  { pattern: /神器/g, replacement: '工具', optionKey: 'plainWords', tier: 'full' },

  // ---- Tense-aware plain human replacements (English) ----
  { pattern: /\bdelved(?: into)?\b/gi, replacement: 'explored', optionKey: 'plainWords', tier: 'full' },
  { pattern: /\bdelving(?: into)?\b/gi, replacement: 'exploring', optionKey: 'plainWords', tier: 'full' },
  { pattern: /\bdelve(?: into)?\b/gi, replacement: 'explore', optionKey: 'plainWords', tier: 'full' },
  { pattern: /\bleveraged\b|\butilized\b/gi, replacement: 'used', optionKey: 'plainWords', tier: 'full' },
  { pattern: /\bleverages\b|\butilizes\b/gi, replacement: 'uses', optionKey: 'plainWords', tier: 'full' },
  { pattern: /\bleveraging\b|\butilizing\b/gi, replacement: 'using', optionKey: 'plainWords', tier: 'full' },
  { pattern: /\bleverage\b|\butilize\b/gi, replacement: 'use', optionKey: 'plainWords', tier: 'full' },
  { pattern: /\belevated\b/gi, replacement: 'improved', optionKey: 'plainWords', tier: 'full' },
  { pattern: /\belevates\b/gi, replacement: 'improves', optionKey: 'plainWords', tier: 'full' },
  { pattern: /\belevating\b/gi, replacement: 'improving', optionKey: 'plainWords', tier: 'full' },
  { pattern: /\belevate\b/gi, replacement: 'improve', optionKey: 'plainWords', tier: 'full' },
  { pattern: /\bunlocks (?:your |the )?(?:full )?potential\b/gi, replacement: 'works better', optionKey: 'plainWords', tier: 'full' },
  { pattern: /\bunlocked (?:your |the )?(?:full )?potential\b/gi, replacement: 'worked better', optionKey: 'plainWords', tier: 'full' },
  { pattern: /\bunlocking (?:your |the )?(?:full )?potential\b/gi, replacement: 'working better', optionKey: 'plainWords', tier: 'full' },
  { pattern: /\bunlock (?:your |the )?(?:full )?potential\b/gi, replacement: 'work better', optionKey: 'plainWords', tier: 'full' },
  { pattern: /\bfostered\b/gi, replacement: 'built', optionKey: 'plainWords', tier: 'full' },
  { pattern: /\bfosters\b/gi, replacement: 'builds', optionKey: 'plainWords', tier: 'full' },
  { pattern: /\bfostering\b/gi, replacement: 'building', optionKey: 'plainWords', tier: 'full' },
  { pattern: /\bfoster\b/gi, replacement: 'build', optionKey: 'plainWords', tier: 'full' },
  {
    pattern: /\brobust(?!\s+(?:coffee|tea|wine|beer|espresso|roast|flavor|aroma|broth|cheese|taste|brew))\b/gi,
    replacement: 'reliable',
    optionKey: 'plainWords',
    tier: 'full',
  },
  { pattern: /\bpivotal|crucial|paramount\b/gi, replacement: 'key', optionKey: 'plainWords', tier: 'full' },
  { pattern: /\bseamlessly\b/gi, replacement: 'smoothly', optionKey: 'plainWords', tier: 'full' },
  { pattern: /\bmultifaceted\b/gi, replacement: 'complex', optionKey: 'plainWords', tier: 'full' },
  { pattern: /\bholistic\b/gi, replacement: 'complete', optionKey: 'plainWords', tier: 'full' },
  { pattern: /\bgroundbreaking|revolutionary|game[- ]changing\b/gi, replacement: 'new', optionKey: 'plainWords', tier: 'full' },
  { pattern: /\bgame[- ]changer\b/gi, replacement: 'real improvement', optionKey: 'plainWords', tier: 'full' },
  { pattern: /\bsynergistic\b/gi, replacement: 'combined', optionKey: 'plainWords', tier: 'full' },
  { pattern: /\bsynergy\b/gi, replacement: 'teamwork', optionKey: 'plainWords', tier: 'full' },
  { pattern: /\bever[- ]evolving\b/gi, replacement: 'changing', optionKey: 'plainWords', tier: 'full' },
  { pattern: /\bcutting[- ]edge\b/gi, replacement: 'modern', optionKey: 'plainWords', tier: 'full' },
  { pattern: /\bvibrant\b/gi, replacement: 'healthy', optionKey: 'plainWords', tier: 'full' },
  { pattern: /\bnavigate the (?:complex )?landscape\b/gi, replacement: 'handle this space', optionKey: 'plainWords', tier: 'full' },
  { pattern: /\bunderscore(?:s|d)? the importance\b/gi, replacement: 'show why it matters', optionKey: 'plainWords', tier: 'full' },
  { pattern: /\bparadigm shift\b/gi, replacement: 'big shift', optionKey: 'plainWords', tier: 'full' },
  { pattern: /\btestament to\b/gi, replacement: 'sign of', optionKey: 'plainWords', tier: 'full' },
  { pattern: /\btapestry\b/gi, replacement: 'mix', optionKey: 'plainWords', tier: 'full' },
  { pattern: /\brealm\b/gi, replacement: 'field', optionKey: 'plainWords', tier: 'full' },
];

export function tidyProse(text: string, locale: Locale): string {
  // Stash triple-backtick code blocks so indentation & comments inside code stay byte-identical
  const codeBlocks: string[] = [];
  const normalizedInput = text
    .replace(/\u200b|\u200c|\u200d|\ufeff/g, '')
    .replace(/\r\n?/g, '\n');

  let out = normalizedInput.replace(/```[\s\S]*?(?:```|$)/g, (block) => {
    const idx = codeBlocks.push(block) - 1;
    return `\u0000CODE_${idx}\u0000`;
  });

  out = out
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/[，,]{2,}/g, '，')
    .replace(/([，,；;])[ \t]*([。！？；])/g, '$2')
    .replace(/([。！？])[ \t]*[，,]/g, '$1')
    .replace(/^[，,、。.;:!?！？；：\s]+/, '')
    .replace(/[ \t]+([,.;:!?])/g, '$1')
    .replace(/([：；，。！？])[ \t]+/g, '$1')
    .replace(/([：；。！？])也[ \t]*(?=\n|$)/g, '$1')
    .replace(/的的/g, '的')
    .trim()
    .replace(/[，,；;]+$/g, locale === 'en' ? '.' : '。')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  if (locale === 'en') {
    out = out
      .replace(/,\s*(?:and|but)\s*$/i, '.')
      .replace(/\s+(?:and|but|or)$/i, '.')
      .replace(/^[a-z]/, (c) => c.toUpperCase())
      .replace(/([.!?][ \t]+|\n+)([a-z])/g, (_, sep: string, c: string) => `${sep}${c.toUpperCase()}`)
      .replace(/(\|[ \t]+)([a-z])(?=[^|\n]{18,}[.!?][ \t]*\|)/g, (_, sep: string, c: string) => `${sep}${c.toUpperCase()}`);
  }

  return out.replace(/\u0000CODE_(\d+)\u0000/g, (_, idx: string) => codeBlocks[Number(idx)] ?? '');
}

/**
 * Unwraps mechanical bullet lists into flowing human paragraphs (NEVER the opposite!).
 */
export function unwrapBulletsToProse(text: string, locale: Locale): string {
  const lines = text.split(/\r?\n/);
  const resultBlocks: string[] = [];
  let pendingItems: string[] = [];

  const flushItems = () => {
    if (pendingItems.length === 0) return;
    const joined = pendingItems
      .map((item) => item.replace(/[。！!.?？；;,，]+$/, '').trim())
      .filter(Boolean)
      .join(locale === 'en' ? '. ' : '。');
    if (joined) {
      resultBlocks.push(locale === 'en' ? `${joined}.` : `${joined}。`);
    }
    pendingItems = [];
  };

  for (const rawLine of lines) {
    const bulletMatch = rawLine.match(/^[ \t]*(?:[-*•]|\d+[.)、])[ \t]+(.+)$/);
    if (bulletMatch) {
      pendingItems.push(bulletMatch[1].trim());
    } else {
      flushItems();
      resultBlocks.push(rawLine);
    }
  }
  flushItems();

  return resultBlocks.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

function applyRulesPass(
  raw: string,
  options: CleanOptions,
  tier: 'light' | 'full',
  locale: Locale,
): string {
  let text = raw.trim();
  if (!text) return '';
  const formalSpec = isFormalLegalSpec(text);

  for (const rule of REWRITE_RULES) {
    if (!options[rule.optionKey]) continue;
    if (tier === 'light' && rule.tier === 'full') continue;
    if (rule.skipInFormalSpec && formalSpec) continue;

    const masked = maskProtectedSpans(text);
    rule.pattern.lastIndex = 0;
    const edits: Array<{ start: number; end: number; value: string }> = [];
    let m: RegExpExecArray | null;
    while ((m = rule.pattern.exec(masked)) !== null) {
      if (m[0].length === 0) {
        rule.pattern.lastIndex++;
        continue;
      }
      const originalSlice = text.slice(m.index, m.index + m[0].length);
      const nextSlice = originalSlice.replace(
        new RegExp(rule.pattern.source, rule.pattern.flags.replace('g', '')),
        rule.replacement,
      );
      edits.push({ start: m.index, end: m.index + m[0].length, value: nextSlice });
    }
    for (let i = edits.length - 1; i >= 0; i--) {
      const e = edits[i];
      text = `${text.slice(0, e.start)}${e.value}${text.slice(e.end)}`;
    }
  }

  // Only replace bare em-dashes when dense (>= 3) or obvious AI contrast cadence
  if (tier === 'full' && options.stripFormatting && !formalSpec) {
    const masked = maskProtectedSpans(text);
    const dashCount = (masked.match(/—/g) ?? []).length;
    if (dashCount >= 3 || (locale === 'en' && dashCount >= 1 && /not merely|—for instance/.test(text))) {
      const codeBlocks: string[] = [];
      let stashed = text.replace(/```[\s\S]*?(?:```|$)/g, (b) => {
        const idx = codeBlocks.push(b) - 1;
        return `\u0000CODE_${idx}\u0000`;
      });
      stashed = stashed.replace(/[ \t]*—[ \t]*/g, ', ');
      text = stashed.replace(/\u0000CODE_(\d+)\u0000/g, (_, idx: string) => codeBlocks[Number(idx)] ?? '');
    }
  }

  if (tier === 'full' && options.mergeToProse) {
    text = unwrapBulletsToProse(text, locale);
  }

  return tidyProse(text, locale) || raw.trim();
}

export function applySingleSlopFix(
  input: string,
  hintOrIssue: Pick<SlopHint, 'ruleId' | 'quote' | 'start' | 'end'>,
  locale: Locale,
): string {
  if (hintOrIssue.ruleId === 'mech-bullet-prose') {
    return unwrapBulletsToProse(input, detectTextLocale(input, locale));
  }

  const rule = REWRITE_RULES.find((r) => {
    if (!hintOrIssue.quote) return false;
    r.pattern.lastIndex = 0;
    return r.pattern.test(hintOrIssue.quote);
  });

  let start = typeof hintOrIssue.start === 'number' ? hintOrIssue.start : -1;
  let end = typeof hintOrIssue.end === 'number' ? hintOrIssue.end : -1;
  if ((start < 0 || end <= start) && hintOrIssue.quote) {
    const idx = input.indexOf(hintOrIssue.quote);
    if (idx !== -1) {
      start = idx;
      end = idx + hintOrIssue.quote.length;
    }
  }
  if (start < 0 || end <= start) return input;

  const originalSlice = input.slice(start, end);
  const replacement = rule
    ? originalSlice.replace(
        new RegExp(rule.pattern.source, rule.pattern.flags.replace('g', '')),
        rule.replacement,
      )
    : '';
  return tidyProse(`${input.slice(0, start)}${replacement}${input.slice(end)}`, detectTextLocale(input, locale)) || input;
}

export function getFixLabel(ruleId: string | undefined, locale: Locale = 'zh'): string | null {
  if (!ruleId) return null;
  if (ruleId === 'readability-long-sentences') return null;
  if (ruleId === 'mech-bullet-prose') return locale === 'en' ? 'To prose' : '合为段落';
  if (ruleId.startsWith('buzzword-')) return locale === 'en' ? 'Plain word' : '改人话';
  if (ruleId.startsWith('mech-contrast')) return null;
  return locale === 'en' ? 'Cut' : '删去';
}

export function canFixIssue(issue: TextIssue): boolean {
  return Boolean(getFixLabel(issue.ruleId));
}

export function cleanAllSlop(
  input: string,
  mode: ContentMode,
  uiLocale: Locale = 'zh',
  options: CleanOptions = DEFAULT_CLEAN_OPTIONS,
): { text: string; appliedCount: number } {
  const before = input.trim();
  if (!before) return { text: '', appliedCount: 0 };
  const textLocale = detectTextLocale(before, uiLocale);
  const beforeHints = runSlopLint(before, mode, uiLocale, options);
  const cleaned = applyRulesPass(before, options, 'full', textLocale);
  const afterHints = runSlopLint(cleaned, mode, uiLocale, options);
  const diffCount = Math.max(0, beforeHints.length - afterHints.length);
  return {
    text: cleaned,
    appliedCount: cleaned !== before ? Math.max(1, diffCount) : 0,
  };
}

function summarizeCleanResult(locale: Locale, score: number, issues: TextIssue[]): string {
  const counts = {
    framing: issues.filter((i) => i.type === 'ai_framing').length,
    buzz: issues.filter((i) => i.type === 'buzzword').length,
    filler: issues.filter((i) => i.type === 'throat_clearing').length,
    hedge: issues.filter((i) => i.type === 'hedging').length,
    mech: issues.filter((i) => i.type === 'mechanical_structure').length,
  };

  if (locale === 'en') {
    const parts: string[] = [];
    if (counts.framing) parts.push(`${counts.framing} framing`);
    if (counts.buzz) parts.push(`${counts.buzz} buzzword${counts.buzz > 1 ? 's' : ''}`);
    if (counts.filler) parts.push(`${counts.filler} filler`);
    if (counts.hedge) parts.push(`${counts.hedge} hedge${counts.hedge > 1 ? 's' : ''}`);
    if (counts.mech) parts.push(`${counts.mech} robotic`);
    if (parts.length === 0) return `Voice score ${score}/100 — reads cleanly and naturally.`;
    return `Detected ${parts.join(', ')}. Cleaned into smooth human paragraphs.`;
  }

  const parts: string[] = [];
  if (counts.framing) parts.push(`${counts.framing} 处客套`);
  if (counts.buzz) parts.push(`${counts.buzz} 个大词`);
  if (counts.filler) parts.push(`${counts.filler} 处水词`);
  if (counts.hedge) parts.push(`${counts.hedge} 处和稀泥`);
  if (counts.mech) parts.push(`${counts.mech} 处机械腔`);
  if (parts.length === 0) return `人感分 ${score}，行文自然干脆，几乎没有 AI 腔。`;
  return `检出 ${parts.join('、')}，已去味并保留自然段落节奏。`;
}

/**
 * Pure human-prose de-noiser (zero prompt-engineering templates, zero bullet conversion).
 */
export function runLocalClean(
  rawInput: string,
  mode: ContentMode,
  uiLocale: Locale = 'zh',
  options: CleanOptions = DEFAULT_CLEAN_OPTIONS,
): CleanResult {
  const input = rawInput.trim();
  const textLocale = detectTextLocale(input, uiLocale);
  const hints = runSlopLint(input, mode, uiLocale, options);
  const score = computeHumanScore(input, hints);

  const severityOrder: Record<TextIssue['type'], number> = {
    ai_framing: 0,
    hedging: 1,
    buzzword: 2,
    throat_clearing: 3,
    mechanical_structure: 4,
  };

  const issues: TextIssue[] = hints
    .map<TextIssue>((h) => ({
      type: h.type,
      quote: h.quote,
      reason: h.reason,
      suggestion: h.suggestion,
      ruleId: h.ruleId,
    }))
    .sort((a, b) => severityOrder[a.type] - severityOrder[b.type]);

  const optimizedClean = applyRulesPass(input, options, 'full', textLocale);
  const optimizedLight = applyRulesPass(input, options, 'light', textLocale);

  return {
    score,
    summary: summarizeCleanResult(textLocale, score, issues),
    issues,
    optimized_clean: optimizedClean,
    optimized_light: optimizedLight,
  };
}

export function buildMetaEditBundle(rawText: string, mode: ContentMode, uiLocale: Locale = 'zh'): string {
  const textLocale = detectTextLocale(rawText, uiLocale);
  const system = buildSystemPrompt(mode, textLocale);
  const user = buildUserPrompt(rawText.trim(), mode, textLocale);
  return `${system}\n\n---\n\n${user}`;
}
