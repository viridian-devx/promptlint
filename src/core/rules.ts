import type { IssueType, LocalHint, Scenario } from './types';

interface RegexRule {
  id: string;
  type: IssueType;
  pattern: RegExp;
  label: string;
  reason: string;
  suggestion: string;
}

const PHRASE_RULES: RegexRule[] = [
  // ---- Spec-mandated redundant persona / filler rules ----
  {
    id: 'persona-years-zh',
    type: 'redundant_fluff',
    pattern: /你是一个(?:拥有)?\s*\d+\s*年(?:以上)?经验的[^，。；\n]{0,16}/g,
    label: '冗余专家人设',
    reason: '虚构从业年限不增加知识密度，纯消耗上下文。',
    suggestion: '删除年限修饰，直接描述目标读者、领域约束与验收标准。',
  },
  {
    id: 'persona-world-class-zh',
    type: 'redundant_fluff',
    pattern: /世界顶级(?:的)?|全球顶尖(?:的)?|行业天花板|大师级(?:别)?/g,
    label: '夸张头衔修饰',
    reason: '“世界顶级”属于空洞形容词，模型无法映射为具体质量标准。',
    suggestion: '改用具体质量判据（如时间复杂度、数据来源、论据结构）。',
  },
  {
    id: 'persona-senior-zh',
    type: 'redundant_fluff',
    pattern: /请你?扮演一位资深的[^，。；\n]{0,16}|作为一名资深的[^，。；\n]{0,16}/g,
    label: '冗余角色扮演',
    reason: '空泛角色开场白收益极低，常诱发模型输出套话。',
    suggestion: '删去“扮演资深XX”，直接声明输出视角或专业术语级别。',
  },
  {
    id: 'fluff-think-hard-zh',
    type: 'redundant_fluff',
    pattern: /请你?认真思考|请你?仔细思考|请你?深呼吸|深呼吸一下|一步一步(?:地)?思考|加油|这对我非常重要/g,
    label: '无效情绪/思考指令',
    reason: '情绪激励或空泛思考口令无法替代明确的推理步骤或校验规则。',
    suggestion: '替换为具体任务拆解（如“先列根因，再给最小复现与修复”）。',
  },
  {
    id: 'fluff-polite-zh',
    type: 'redundant_fluff',
    pattern: /你好[呀啊吗]?[，,！!]*|麻烦你|请问你能|谢谢[你呀]?[！!。]*|非常感谢/g,
    label: '客套寒暄',
    reason: '寒暄语会降低指令信噪比，也容易让模型回以啰嗦开场白。',
    suggestion: '删除寒暄，首句直入动词任务目标。',
  },
  {
    id: 'persona-en',
    type: 'redundant_fluff',
    pattern: /act as (?:a|an) (?:world[- ]class|senior|expert)[^.,;\n]{0,36}|with \d+\+?\s*years? of experience/gi,
    label: '冗余英文人设',
    reason: 'Inflated persona framing adds tokens without defining rubric criteria.',
    suggestion: 'State the task, domain constraints, and evaluation bar directly.',
  },
  {
    id: 'fluff-en',
    type: 'redundant_fluff',
    pattern: /take a deep breath|think very carefully|this is very important to me|please do your best/gi,
    label: '无效情绪激励',
    reason: 'Generic pep-talk phrases do not specify verification steps.',
    suggestion: 'Replace with explicit reasoning checks or failure-mode constraints.',
  },

  // ---- Spec-mandated vague term rules ----
  {
    id: 'vague-try-zh',
    type: 'vague_term',
    pattern: /尽量/g,
    label: '尽量',
    reason: '“尽量”是软性约束，模型难以判断优先级与底线。',
    suggestion: '改为硬性要求（“必须 / 仅限”）或标明权衡优先级。',
  },
  {
    id: 'vague-approx-zh',
    type: 'vague_term',
    pattern: /大概|差不多|左右|大致上?|随便说说/g,
    label: '大概/差不多',
    reason: '范围与精度未量化，导致输出颗粒度不可控。',
    suggestion: '指定字数区间、要点条数或精确度要求。',
  },
  {
    id: 'vague-detail-zh',
    type: 'vague_term',
    pattern: /详细一点|详尽一点|尽可能全面|不要遗漏任何细节|深入浅出|全面(?:分析|介绍|讲解)/g,
    label: '详细/全面',
    reason: '“详细/全面”易诱发模型灌水扩写，偏离核心问题。',
    suggestion: '列出必须覆盖的 2–4 个维度，并设置篇幅上限。',
  },
  {
    id: 'vague-well-zh',
    type: 'vague_term',
    pattern: /好好(?:写|改|看|弄|分析|整理)?|认真(?:看|写|检查)|用心/g,
    label: '好好/认真',
    reason: '主观态度词没有可执行的验收标准。',
    suggestion: '说明“好”的具体维度（准确性、可读性、边界覆盖等）。',
  },
  {
    id: 'vague-best-zh',
    type: 'vague_term',
    pattern: /最好|尽可能|帮我看看|帮我弄一下|帮我写一下|简单介绍(?:一下)?/g,
    label: '最好/帮我看看',
    reason: '动词与期望结果过于宽泛，模型只能靠猜测补全意图。',
    suggestion: '改为明确动作（如“定位报错原因 / 列出 3 条风险 / 输出 diff”）。',
  },
  {
    id: 'vague-pro-zh',
    type: 'vague_term',
    pattern: /专业一点|高级一点|高情商(?:一点)?|有深度(?:一点)?|通俗易懂(?:一点)?|大气一点|接地气/g,
    label: '专业/高级',
    reason: '抽象风格词因人而异，容易跑偏语体。',
    suggestion: '给出受众画像与语气禁忌（如“面向后端工程师，禁营销形容词”）。',
  },
  {
    id: 'vague-polish-zh',
    type: 'vague_term',
    pattern: /帮我润色(?:一下)?|优化一下|改好一点|完善一下|提升一下/g,
    label: '帮我润色/优化',
    reason: '未说明保留什么、删除什么以及衡量优化的标准。',
    suggestion: '指定目标（如“压缩 30%、消除病句、保留技术术语原貌”）。',
  },
  {
    id: 'vague-etc-zh',
    type: 'vague_term',
    pattern: /等等|之类的|什么的/g,
    label: '等等/之类的',
    reason: '开放式列举边界模糊，模型可能遗漏关键项或擅自发散。',
    suggestion: '枚举完整清单，或明确“仅覆盖以下项”。',
  },
  {
    id: 'vague-en',
    type: 'vague_term',
    pattern: /\b(as much as possible|as detailed as possible|maybe|somehow|kind of|sort of|make it better|professional tone|best possible)\b/gi,
    label: '模糊英文修饰',
    reason: 'Vague qualifiers leave scope, depth, and acceptance criteria undefined.',
    suggestion: 'Specify exact scope, target audience, word cap, or rubric.',
  },
];

interface ConflictPair {
  id: string;
  a: RegExp;
  b: RegExp;
  label: string;
  reason: string;
  suggestion: string;
}

const CONFLICT_PAIRS: ConflictPair[] = [
  {
    id: 'conflict-length',
    a: /不要太长|简短|简洁|一句话|极简|精简|越短越好|short|concise|brief/i,
    b: /详细一点|详尽|尽可能全面|完整代码|所有细节|不要遗漏|长篇|comprehensive|exhaustive|very detailed/i,
    label: '篇幅矛盾',
    reason: '同时要求“简短/极简”与“详细/完整”，模型会随机牺牲一侧。',
    suggestion: '拆分层级（如“先给 3 行结论，再附完整代码；勿写逐行解说”）。',
  },
  {
    id: 'conflict-tone',
    a: /语气好一点|委婉|客气|温和|友好|polite|friendly|soft/i,
    b: /强硬|严厉|锋利|不客气|施压|最后通牒|firm|aggressive|strict tone/i,
    label: '语气冲突',
    reason: '“委婉/客气”与“强硬/施压”方向相反，容易产出别扭折中稿。',
    suggestion: '指定具体策略（如“措辞礼貌无指责，但明确截止日与违约后果”）。',
  },
  {
    id: 'conflict-code-only',
    a: /只输出代码|仅返回代码|不要解释|code only|no explanation/i,
    b: /解释原理|逐行说明|讲清楚为什么|explain why|step-by-step explanation/i,
    label: '输出范围冲突',
    reason: '既要求“只输出代码”又要求“解释原理”，结构无法同时满足。',
    suggestion: '明确分块：先给代码块，或限制解释 ≤ 3 行注释。',
  },
];

const FORMAT_HINT_REGEX =
  /(json|yaml|xml|csv|markdown|表格|table|列表|bullet|清单|分点|编号|标题|字以内|字左右|不超过\s*\d+\s*字|lines?|words?|sentences?|行以内|段以内|格式[:：]|输出模板|schema|diff|代码块)/i;

const CONSTRAINT_HINT_REGEX =
  /(不要|禁止|不得|避免|严禁|勿|不确定|未知|无法确认|编造|幻觉|迎合|客套|开场白|do not|don't|never|avoid|no fluff|hallucinat|uncertain|cite|only use|仅基于|严格依据)/i;

const SCENARIO_FORMAT_SUGGESTION: Record<Scenario, string> = {
  general: '补充结构与长度上限（如“分 3 点列表，每点 ≤ 30 字”）。',
  coding: '明确输出格式（如“先给根因 1 句，再给最小 diff 代码块”）。',
  analysis: '指定结构（如“结论 + 关键证据表格 + 未提及/待核实项”）。',
  writing: '限定字数、分段或主题行格式（如“含主题行，正文 ≤ 180 字”）。',
};

const SCENARIO_CONSTRAINT_SUGGESTION: Record<Scenario, string> = {
  general: '补充“不确定处直接说明，禁止编造；省略客套开场白”。',
  coding: '补充“勿臆测未提供的依赖版本；禁止无意义重构无关代码”。',
  analysis: '补充“仅基于给定材料，未提及信息标注[未说明]，禁止脑补”。',
  writing: '补充“禁止空洞套话与夸张形容词；保留所有事实/金额/日期原貌”。',
};

/**
 * Runs instant deterministic regex & structural lint checks on raw prompt text.
 */
export function runLocalLint(input: string, scenario: Scenario = 'general'): LocalHint[] {
  const text = input.trim();
  if (!text) return [];

  const hints: LocalHint[] = [];
  const usedRanges: Array<[number, number]> = [];

  const overlaps = (start: number, end: number) =>
    usedRanges.some(([s, e]) => start < e && end > s);

  // 1. Phrase / Regex matches
  for (const rule of PHRASE_RULES) {
    rule.pattern.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = rule.pattern.exec(text)) !== null) {
      const start = match.index;
      const end = start + match[0].length;
      if (overlaps(start, end)) continue;

      usedRanges.push([start, end]);
      hints.push({
        id: `${rule.id}-${start}`,
        ruleId: rule.id,
        type: rule.type,
        label: match[0].trim().slice(0, 20),
        quote: match[0].trim(),
        reason: rule.reason,
        suggestion: rule.suggestion,
        start,
        end,
      });

      // Prevent duplicate spam for same rule; keep first 2 occurrences
      const sameRuleCount = hints.filter((h) => h.id.startsWith(`${rule.id}-`)).length;
      if (sameRuleCount >= 2) break;
    }
  }

  // 2. Logical conflict detection
  for (const pair of CONFLICT_PAIRS) {
    const matchA = text.match(pair.a);
    const matchB = text.match(pair.b);
    if (matchA && matchB) {
      hints.push({
        id: pair.id,
        ruleId: pair.id,
        type: 'conflict',
        label: pair.label,
        quote: `${matchA[0]} ↔ ${matchB[0]}`,
        reason: pair.reason,
        suggestion: pair.suggestion,
      });
    }
  }

  // 3. Structural missing-format check (only when prompt has meaningful length)
  if (text.length >= 10 && !FORMAT_HINT_REGEX.test(text)) {
    hints.push({
      id: 'missing-format-global',
      ruleId: 'missing-format-global',
      type: 'missing_format',
      label: '未指定输出格式/长度',
      quote: null,
      reason: '未规定结构或篇幅，模型默认会输出冗长散文。',
      suggestion: SCENARIO_FORMAT_SUGGESTION[scenario],
    });
  }

  // 4. Structural missing-constraint check
  if (text.length >= 10 && !CONSTRAINT_HINT_REGEX.test(text)) {
    hints.push({
      id: 'missing-constraint-global',
      ruleId: 'missing-constraint-global',
      type: 'missing_constraint',
      label: '缺少负面/防幻觉约束',
      quote: null,
      reason: '缺少“禁止什么 / 不确定怎么办”边界，易触发幻觉或废话迎合。',
      suggestion: SCENARIO_CONSTRAINT_SUGGESTION[scenario],
    });
  }

  return hints;
}

/**
 * Computes a quick deterministic clarity score preview (0-100) from local hints.
 */
export function computeLocalScore(input: string, hints: LocalHint[]): number {
  const text = input.trim();
  if (!text) return 0;

  let score = 96;
  const penalties: Record<IssueType, number> = {
    conflict: 18,
    missing_constraint: 12,
    missing_format: 12,
    redundant_fluff: 8,
    vague_term: 7,
  };

  for (const h of hints) {
    score -= penalties[h.type];
  }

  // Tiny reward for having concrete length/format markers & clear bullets
  if (FORMAT_HINT_REGEX.test(text)) score += 3;
  if (CONSTRAINT_HINT_REGEX.test(text)) score += 3;
  if (text.length < 12) score -= 18;

  return Math.max(12, Math.min(98, Math.round(score)));
}
