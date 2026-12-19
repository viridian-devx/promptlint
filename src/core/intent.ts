import type { Locale, Scenario } from './types';

export type UniversalIntent =
  | 'prose'
  | 'story'
  | 'travel'
  | 'learning'
  | 'recipe'
  | 'career'
  | 'social'
  | 'product'
  | 'brainstorm'
  | 'debug'
  | 'refactor'
  | 'agent'
  | 'academic'
  | 'summarize'
  | 'rewrite'
  | 'email'
  | 'translate'
  | 'compare'
  | 'explain'
  | 'general';

export interface ExtractedSlots {
  intent: UniversalIntent;
  topic: string | null;
  coreGoal: string | null;
  lengthSpec: string | null;
  tones: string[];
  avoids: string[];
  missingSlots: Array<{ label: Record<Locale, string>; placeholder: Record<Locale, string>; reason: Record<Locale, string> }>;
  wantsHumanLike: boolean;
}

export function detectUniversalIntent(text: string, scenario: Scenario): UniversalIntent {
  // Explicit specialized scenarios win unless text clearly asks for something else
  if (scenario === 'agent' || /system prompt|agent|tool call|工具调用|智能体|系统提示词/i.test(text)) {
    return 'agent';
  }
  if (scenario === 'academic' || /论文|文献综述|doi|bibtex|abstract|methodology|学术|同行评审|citation/i.test(text)) {
    return 'academic';
  }
  if (/小故事|短篇|故事|小说|童话|剧本|寓言|short story|fiction|fable|tale|bedtime story/i.test(text)) {
    return 'story';
  }
  if (
    /(?:写|描写|描绘|记录|描述)(?:一点|一些|点|几句|一段|一篇|个)?[^。！？\n]{0,20}(?:感觉|感受|体验|心情|情绪|氛围|画面|场景|日常|经历|想法|念头|瞬间|样子|状态|回忆|片段|心境)|一段文字|一段话|散文|随笔|日记|描写|描绘|短文|小作文|\b(?:write|draft|capture|describe)\s+(?:a\s+)?(?:(?:bit|little|few|short|brief|quick|simple|plain|small|[a-z]+)\s+){0,3}(?:paragraph|passage|vignette|reflection|essay|piece|description|note|lines?|sentences?|thoughts?|mood|feeling|vibe|moment|scene)\b|\bwrite\s+(?:a\s+(?:bit|little)\s+)?about\b|\b(?:capture|describe)\s+(?:the\s+feeling|what\s+it\s+feels?\s+like|how\s+it\s+feels?)\b/i.test(
      text,
    )
  ) {
    return 'prose';
  }
  if (/旅游|旅行|攻略|行程|景点|出游|\d+\s*[天日]游|去.+玩|itinerary|trip to|travel plan|vacation/i.test(text)) {
    return 'travel';
  }
  if (/学习计划|怎么学|入门|备考|路线图|自学|学会|study plan|learn\s+\w+|roadmap to learn/i.test(text)) {
    return 'learning';
  }
  if (/菜谱|做饭|做个.*菜|晚饭|早餐|午餐|减脂餐|冰箱|食材|recipe|what to cook|meal prep|dinner idea/i.test(text)) {
    return 'recipe';
  }
  if (/简历|面试|自我介绍|答辩|汇报|求职|辞职|resume|cv\b|interview|cover letter|elevator pitch/i.test(text)) {
    return 'career';
  }
  if (/小红书|朋友圈|抖音|微博|公众号|文案|标题党|发帖|推文|caption|tweet|linkedin post|social post|instagram/i.test(text)) {
    return 'social';
  }
  if (/送啥|送什么|礼物|推荐.*(?:买|选|一款|个)|买什么|pick(?:ing)? a|which .+ should i buy|gift idea|recommend a/i.test(text)) {
    return 'product';
  }
  if (/取名|起名|点子|创意|选题|想几个|脑暴|brainstorm|name ideas|creative ideas/i.test(text)) {
    return 'brainstorm';
  }
  if (/报错|bug|error|exception|stack|crash|调试|修复|debug|fix\b|fails?/i.test(text)) {
    return 'debug';
  }
  if (/重构|refactor|优化代码|clean up|性能/i.test(text)) {
    return 'refactor';
  }
  if (/翻译|translate/i.test(text)) {
    return 'translate';
  }
  if (/邮件|email|催款|follow[- ]up|通知函|reply to/i.test(text)) {
    return 'email';
  }
  if (/对比|比较|compare|vs\b|trade[- ]off|差异/i.test(text)) {
    return 'compare';
  }
  if (/润色|改写|落地页|rewrite|polish|edit this|landing page/i.test(text)) {
    return 'rewrite';
  }
  if (/总结|摘要|提炼|财报|报告|分析|summarize|summary|analyze|report|findings/i.test(text)) {
    return 'summarize';
  }
  if (/解释|原理|怎么理解|为什么|explain|how does|why does/i.test(text)) {
    return 'explain';
  }
  if (scenario === 'coding') return 'debug';
  if (scenario === 'analysis') return 'summarize';
  if (scenario === 'writing') return 'rewrite';
  return 'general';
}

const TONE_MAP: Array<{ pattern: RegExp; label: Record<Locale, string> }> = [
  { pattern: /轻松|chill|relaxed|lighthearted/i, label: { zh: '轻松日常', en: 'lighthearted' } },
  { pattern: /幽默|搞笑|有趣|funny|witty|humorous/i, label: { zh: '适度幽默', en: 'lightly witty' } },
  { pattern: /平平常常|平实|朴素|朴实|生活化|白描|不浮夸|plainspoken|understated|everyday|unpretentious/i, label: { zh: '平实朴素', en: 'plain & understated' } },
  { pattern: /像普通人|普通人(?:视角|心里)|内心独白|碎碎念|大白话|像聊天|ordinary person|regular person|everyday voice/i, label: { zh: '普通人口吻', en: 'everyday voice' } },
  { pattern: /句子(?:再)?简单|短句|句式简单|别用长难句|simple sentences?|short sentences?/i, label: { zh: '简短句式', en: 'short simple sentences' } },
  { pattern: /顺口|流畅|顺畅|好读|smooth|readable|easy flow|flowing/i, label: { zh: '读感顺口', en: 'smooth flow' } },
  { pattern: /自然|接地气|真实|口语|natural|conversational|authentic/i, label: { zh: '自然真实', en: 'natural & grounded' } },
  { pattern: /治愈|温暖|温馨|warm|cozy|comforting/i, label: { zh: '温暖治愈', en: 'warm & comforting' } },
  { pattern: /简洁|利落|干脆|crisp|concise|brief/i, label: { zh: '简洁利落', en: 'concise' } },
  { pattern: /客观|理性|中立|objective|neutral/i, label: { zh: '客观克制', en: 'objective' } },
  { pattern: /礼貌|温和|委婉|polite|courteous|gentle/i, label: { zh: '礼貌得体', en: 'courteous' } },
  { pattern: /正式|商务|专业|formal|professional/i, label: { zh: '克制专业', en: 'restrained & professional' } },
  { pattern: /简单|通俗|小白|beginner|simple|easy/i, label: { zh: '通俗易懂', en: 'plain & accessible' } },
];

const AI_SOUNDING_REGEX =
  /一看就是\s*ai|像\s*ai\s*写|ai\s*味|机器人味|生硬|机械感|sound(?:s)?\s*(?:like\s*ai|robotic)|ai[- ]sounding|less robotic/i;

function extractLengthSpec(text: string, locale: Locale, intent: UniversalIntent): string | null {
  // Exact numeric length (preserve verbatim!)
  const zhExact = text.match(/(\d+\s*(?:[-–~到至]\s*\d+)?\s*(?:个?字|词|句|条|点|段|分钟|天|日|小时))/);
  if (zhExact) return zhExact[1].replace(/\s+/g, '');

  const enExact = text.match(/(\d+\s*(?:[-–to]+\s*\d+)?\s*(?:words?|sentences?|bullets?|lines?|days?|minutes?|mins?|hours?))/i);
  if (enExact) return enExact[1].trim();

  // Vague length ranges → propose clean concrete defaults!
  if (/几百个?字|a few hundred words/i.test(text)) {
    return locale === 'en' ? '300–500 words (adjustable)' : '300–500 字（可按需调整）';
  }
  if (/几十个?字|few dozen words/i.test(text)) {
    return locale === 'en' ? '50–100 words' : '50–100 字';
  }
  if (/几千个?字|few thousand words/i.test(text)) {
    return locale === 'en' ? '1,500–2,500 words' : '1500–2500 字';
  }
  if (/几分钟|a few minutes/i.test(text)) {
    return locale === 'en' ? '≤ 15 min total prep & cook' : '总耗时 ≤ 15 分钟';
  }
  if (/不用太长|不要太长|别太长|不要写太长|别写太长|不要弄太长|别写太多|字数别太多|简短一点|短一点|别啰嗦|not too long|don't write too much|not too wordy|keep it (?:short|brief|concise)/i.test(text)) {
    if (intent === 'prose') {
      return locale === 'en' ? '150–250 words (single paragraph)' : '150–300 字（单段）';
    }
    return locale === 'en' ? 'concise (≤ 300 words)' : '控制篇幅（≤ 400 字）';
  }
  if (/几天|a few days/i.test(text)) {
    return locale === 'en' ? '3–5 days (confirm exact count)' : '3–5 天（建议填具体天数）';
  }
  return null;
}

function extractAvoidClauses(text: string, locale: Locale): string[] {
  const avoids: string[] = [];
  const seen = new Set<string>();
  const add = (item: string) => {
    const clean = item.trim().replace(/[，,。！？；.!?\s]+$/g, '');
    if (!clean || clean.length < 2) return;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      avoids.push(clean);
    }
  };

  if (AI_SOUNDING_REGEX.test(text)) {
    add(
      locale === 'en'
        ? 'AI clichés and robotic phrasing (use concrete details and natural dialogue)'
        : 'AI 套话与生硬转折（多用具体细节与自然对话）',
    );
  }

  // Extract concrete Chinese negative preferences ("不要太吓人", "不用写得很华丽", "不要好多成语堆在一起", "别搞得怪怪的")
  const zhNegRegex = /(?:不要|别|不用|少用|避免|不想|忌)\s*(?:那种|搞得|弄得|写得|讲得|说得)?([^，,。！？；\n]{2,18})/g;
  let m: RegExpExecArray | null;
  while ((m = zhNegRegex.exec(text)) !== null) {
    const raw = m[1].trim();
    if (/^ai|写?太长|弄?太长|写?太多|太多$|长$|编造|臆测|重构|泄露|客套|废话|太多大道理/i.test(raw)) {
      if (/太多大道理/.test(raw)) add(locale === 'en' ? 'preachy lectures' : '空泛说教与大道理');
      continue;
    }
    if (/成语/.test(raw)) {
      add(locale === 'en' ? 'piling up idioms' : '堆砌成语（改用白话细节描写）');
    } else if (/文艺|矫情|煽情|华丽|辞藻|浮夸|鸡汤|升华|流水账|翻译腔|大词|排比/.test(raw)) {
      const stripped = raw.replace(/^(?:很|太|特别|非常|过于|有点|那么|这么|挺)\s*/, '');
      const cleanRaw = stripped
        .replace(/文艺/, '文艺腔/过度抒情')
        .replace(/华丽/, '辞藻华丽/过度修辞');
      add(cleanRaw);
    } else if (/怪怪的|奇怪|别扭|生硬|不自然|造作|刻意|做作/.test(raw)) {
      add(locale === 'en' ? 'awkward, stiff, or forced phrasing' : '生硬/刻意或不自然表达');
    } else if (/^(太|特别|很|过于|有点|挺)/.test(raw) || /吓人|恐怖|累|辣|贵|难|偏|假|广告|严肃|正式|死板|复杂|夸张|说教|套路|油腻|肉麻|书面|沉重/.test(raw)) {
      const stripped = raw.replace(/^(?:很|太|特别|非常|过于|有点|那么|这么|挺)\s*/, '');
      const normalized = stripped
        .replace(/^吓人/, '恐怖惊悚情节')
        .replace(/^累/, '高强度赶路（留足休息时间）')
        .replace(/^辣/, '重辣刺激口味')
        .replace(/^贵|花太多/, '超预算高消费项')
        .replace(/^难/, '门槛过高的硬核步骤')
        .replace(/^偏/, '冷门偏题内容')
        .replace(/^假/, '虚假夸大经历')
        .replace(/^像广告/, '硬广推销口吻')
        .replace(/^厉害/, '过度炫技/辞藻堆砌');
      add(normalized);
    }
    if (avoids.length >= 4) break;
  }

  // Extract concrete English negative preferences ("nothing too scary", "avoid idioms", "not overly artsy")
  const enNegRegex = /\b(?:nothing too|not too|not overly|don't make it(?: sound)?(?: too)?|avoid|without|no)\s+([a-z][a-z0-9\s-]{2,28})(?=[,.;!?\n]|$)/gi;
  while ((m = enNegRegex.exec(text)) !== null) {
    const raw = m[1].trim();
    if (/long|much|wordy|robotic|ai-sounding|fabricat|guess|preamble|refactor/i.test(raw)) continue;
    if (/scary|dark|spicy|expensive|rushed|heavy|formal|technical|complex|salesy|pushy|cliche|cheesy|cring|idiom|flowery|purple|artsy|pretentious|poetic|dramatic|weird|awkward|stiff|forced|unnatural|jargon|buzzword|emoji|bullet|moraliz|preach|fluff|hype/i.test(raw)) {
      add(raw);
    }
    if (avoids.length >= 4) break;
  }

  return avoids;
}

function detectMissingSlots(
  intent: UniversalIntent,
  text: string,
): ExtractedSlots['missingSlots'] {
  const missing: ExtractedSlots['missingSlots'] = [];

  if (intent === 'story') {
    const hasTopic =
      /关于|主角|发生在|主题|讲的是|设定|围绕|about |featuring |set in |protagonist/i.test(text);
    if (!hasTopic) {
      missing.push({
        label: { zh: '缺少故事题材/主角', en: 'Missing story premise' },
        placeholder: { zh: '{{题材/主角/场景}}', en: '{{premise_or_character}}' },
        reason: {
          zh: '没有主题、主角或冲突，模型只能写出千篇一律的模板故事。',
          en: 'Without a premise, character, or setting, stories collapse into clichés.',
        },
      });
    }
  } else if (intent === 'travel') {
    const hasDest = /日本|东京|大阪|京都|欧洲|巴黎|上海|北京|成都|云南|三亚|泰国|韩国|纽约|伦敦|japan|tokyo|europe|paris|london|nyc/i.test(text);
    const hasBudget = /预算|\d+\s*(?:元|块|万|刀|美元|\$|usd|eur)|budget/i.test(text);
    if (!hasDest) {
      missing.push({
        label: { zh: '缺少目的地', en: 'Missing destination' },
        placeholder: { zh: '{{目的地}}', en: '{{destination}}' },
        reason: {
          zh: '未指定出发地或目的地，无法给出可执行行程。',
          en: 'Specify the destination city/region for actionable planning.',
        },
      });
    }
    if (!hasBudget) {
      missing.push({
        label: { zh: '缺少预算区间', en: 'Missing budget range' },
        placeholder: { zh: '{{预算}}', en: '{{budget}}' },
        reason: {
          zh: '“别花太多”未量化，不同预算对应完全不同的住宿与交通方案。',
          en: '“Not too expensive” needs a numeric budget cap.',
        },
      });
    }
  } else if (intent === 'learning') {
    if (!/零基础|入门|每天|每周|hours?|mins?|beginner|intermediate|daily|weekly/i.test(text)) {
      missing.push({
        label: { zh: '缺少当前基础/投入时间', en: 'Missing level & time/day' },
        placeholder: { zh: '{{当前基础 / 每日可用时长}}', en: '{{current_level / daily_time}}' },
        reason: {
          zh: '未说明基础与每天可用时长，计划容易太浅或根本执行不下去。',
          en: 'Specify starting skill level and daily time budget.',
        },
      });
    }
  } else if (intent === 'recipe') {
    if (!/人份|一个人|两人|\d+\s*人|servings?|for \d+/i.test(text)) {
      missing.push({
        label: { zh: '缺少人数/厨具或忌口', en: 'Missing servings/restrictions' },
        placeholder: { zh: '{{人数 / 忌口 / 可用厨具}}', en: '{{servings / diet / gear}}' },
        reason: {
          zh: '明确份量与忌口，调料比例和做法才能直接照着做。',
          en: 'Servings and dietary limits ensure accurate portions.',
        },
      });
    }
  } else if (intent === 'product') {
    if (!/预算|\d+\s*(?:元|块|\$|usd)|under\s*\$?\d+/i.test(text)) {
      missing.push({
        label: { zh: '缺少具体预算上限', en: 'Missing price cap' },
        placeholder: { zh: '{{预算上限}}', en: '{{max_budget}}' },
        reason: {
          zh: '未给出明确价格区间，推荐范围会失焦。',
          en: 'Provide a firm price range to narrow viable picks.',
        },
      });
    }
  } else if (intent === 'social') {
    if (!/卖点|受众|人群|转化|点赞|评论|target|audience|cta/i.test(text)) {
      missing.push({
        label: { zh: '缺少目标受众/核心卖点', en: 'Missing audience & hook' },
        placeholder: { zh: '{{目标人群 / 核心卖点}}', en: '{{audience / key_hook}}' },
        reason: {
          zh: '缺受众与卖点，文案容易流于空泛种草模板。',
          en: 'Add who should care and the concrete value hook.',
        },
      });
    }
  } else if (intent === 'career') {
    if (!/岗位|年限|jd|职位|role|company|job/i.test(text) && !/产品经理|工程师|设计师|运营|pm\b|engineer|designer/i.test(text)) {
      missing.push({
        label: { zh: '缺少目标岗位/JD', en: 'Missing target role/JD' },
        placeholder: { zh: '{{目标岗位 / JD 关键词}}', en: '{{target_role / JD}}' },
        reason: {
          zh: '未说明目标岗位与级别，建议与题目会过于泛化。',
          en: 'Include the target role and seniority level.',
        },
      });
    }
  }

  return missing;
}

function extractTopic(rawText: string, intent: UniversalIntent): string | null {
  if (intent === 'prose') {
    const zh = rawText.match(
      /(?:写(?:一点|一些|点|几句|一段(?:文字|话)?|一篇(?:散文|随笔|短文)?|个?日记))[，,、\s]*(?:写|描写|描绘|关于|记录)?([^，,。！？；\n]{2,28})/,
    );
    if (zh?.[1]) return zh[1].replace(/^(?:一下|关于)\s*/, '').trim();
    const zhSimple = rawText.match(/(?:描写|描绘|记录|写)(?:一点|一些|点)?(.{2,24}(?:感觉|感受|氛围|画面|场景|心情|情绪|体验|瞬间|想法|念头|回忆|日常|状态|片段|样子))/);
    if (zhSimple?.[1]) return zhSimple[1].replace(/^(?:一下|关于)\s*/, '').trim();
    const en = rawText.match(
      /(?:write\s+(?:a\s+)?(?:(?:bit|little|few|short|brief|quick|simple|plain|small|[a-z]+)\s+){0,3}(?:paragraph|passage|piece|vignette|essay|description|note|lines?|sentences?|thoughts?)|write\s+(?:a\s+(?:bit|little)\s+)?about|describe|capture)\s+(?:about|on|of|capturing|describing)?\s*([^.,;!?\n]{3,80})/i,
    );
    if (en?.[1]) return en[1].trim();
  }
  return null;
}

function deriveCoreGoal(
  intent: UniversalIntent,
  cleanedText: string,
  topic: string | null,
  locale: Locale,
): string | null {
  const goalTitles: Record<UniversalIntent, Record<Locale, string>> = {
    prose: {
      zh: topic ? `写一段描写「${topic}」的自然段文字` : '写一段自然流畅的散文/场景文字',
      en: topic ? `Write a prose paragraph capturing ${topic}` : 'Write a cohesive descriptive paragraph',
    },
    story: { zh: '创作一篇短篇故事', en: 'Write a short story' },
    travel: { zh: '制定旅行行程规划', en: 'Create a travel itinerary' },
    learning: { zh: '制定可执行学习计划', en: 'Build a practical study plan' },
    recipe: { zh: '设计一份易操作菜谱', en: 'Create a simple recipe' },
    career: { zh: '准备求职/面试相关内容', en: 'Prepare career / interview material' },
    social: { zh: '撰写社交媒体发布文案', en: 'Draft a social media post' },
    product: { zh: '筛选并推荐合适选项', en: 'Recommend best-fit options' },
    brainstorm: { zh: '生成候选创意/命名清单', en: 'Generate creative options' },
    debug: { zh: '定位根因并给出最小修复', en: 'Diagnose root cause and return a minimal fix' },
    refactor: { zh: '在保持行为不变前提下重构代码', en: 'Refactor without changing external behavior' },
    agent: { zh: '编写带安全边界的 Agent 系统提示词', en: 'Design a safe Agent system prompt' },
    academic: { zh: '按学术规范客观润色或审阅文稿', en: 'Edit/review text for academic rigor' },
    summarize: { zh: '基于给定材料提炼核心摘要与风险', en: 'Summarize provided source material' },
    rewrite: { zh: '在保留事实前提下改写文本', en: 'Rewrite text while preserving facts' },
    email: { zh: '撰写可直接发送的专业邮件', en: 'Draft a send-ready email' },
    translate: { zh: '准确翻译并保持术语一致', en: 'Translate accurately with consistent terms' },
    compare: { zh: '按统一维度客观对比选项', en: 'Compare options against shared criteria' },
    explain: { zh: '清晰解释核心原理与边界', en: 'Explain core mechanics clearly' },
    general: { zh: cleanedText, en: cleanedText },
  };
  return intent === 'general' ? null : goalTitles[intent][locale];
}

export function extractPromptSlots(
  rawText: string,
  cleanedText: string,
  scenario: Scenario,
  locale: Locale,
): ExtractedSlots {
  const intent = detectUniversalIntent(rawText, scenario);
  const topic = extractTopic(rawText, intent);
  const lengthSpec = extractLengthSpec(rawText, locale, intent);
  const tones: string[] = [];
  for (const item of TONE_MAP) {
    if (item.pattern.test(rawText)) {
      const label = item.label[locale];
      if (!tones.includes(label)) tones.push(label);
    }
  }
  const avoids = extractAvoidClauses(rawText, locale);
  const missingSlots = detectMissingSlots(intent, rawText);
  const wantsHumanLike = AI_SOUNDING_REGEX.test(rawText);
  const coreGoal = deriveCoreGoal(intent, cleanedText, topic, locale);

  return {
    intent,
    topic,
    coreGoal,
    lengthSpec,
    tones: tones.slice(0, 3),
    avoids,
    missingSlots,
    wantsHumanLike,
  };
}
