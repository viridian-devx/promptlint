import { computeLocalScore, runLocalLint } from './rules';
import { extractPlaceholders } from './tokens';
import type { DiagnosisResult, PromptIssue, Scenario } from './types';

const STRIP_PATTERNS: RegExp[] = [
  /你好[呀啊吗]?[，,！!]*\s*/g,
  /请问你能/g,
  /麻烦你/g,
  /你是一个(?:拥有)?\s*\d+\s*年(?:以上)?经验的[^，。；\n]{0,16}[，,。！!]?\s*/g,
  /请你?扮演一位资深的[^，。；\n]{0,16}[，,。！!]?\s*/g,
  /作为一名资深的[^，。；\n]{0,16}[，,。！!]?\s*/g,
  /世界顶级(?:的)?|全球顶尖(?:的)?|行业天花板|大师级(?:别)?/g,
  /请你?认真思考[，,。！!]?\s*/g,
  /请你?仔细思考[，,。！!]?\s*/g,
  /请你?深呼吸[，,。！!]?\s*/g,
  /深呼吸一下[，,。！!]?\s*/g,
  /一步一步(?:地)?思考[，,。！!]?\s*/g,
  /这对我非常重要[，,。！!]?\s*/g,
  /谢谢[你呀]?[！!。]*/g,
  /非常感谢[！!。]*/g,
  /尽量/g,
  /尽可能(?:全面)?/g,
  /详细一点|详尽一点|不要遗漏任何细节/g,
  /差不多就行|差不多|大概/g,
  /好好(?:写|改|看|弄|分析|整理)?/g,
  /最好/g,
  /专业一点|高级一点/g,
  /act as (?:a|an) (?:world[- ]class|senior|expert)[^.,;\n]{0,36}[.,;]?\s*/gi,
  /with \d+\+?\s*years? of experience[.,;]?\s*/gi,
  /take a deep breath[.,!]?\s*/gi,
  /this is very important to me[.,!]?\s*/gi,
  /please do your best[.,!]?\s*/gi,
];

const SCENARIO_CONCISE_SUFFIX: Record<Scenario, string> = {
  general: '分 3–5 点直答，省略寒暄，不确定处直说。',
  coding: '先给根因，再给最小修复代码；勿臆测未提供环境。',
  analysis: '仅依据原文提炼：结论 + 要点列表，未提及处标注[未说明]。',
  writing: '保留全部事实与数据，去掉套话，直接输出终稿。',
};

const SCENARIO_STRICT_TEMPLATE: Record<
  Scenario,
  { constraints: string[]; format: string }
> = {
  general: {
    constraints: [
      '不确定或缺少前提之处直接指出并列出待确认项，严禁编造',
      '删除开场寒暄、自我介绍与收尾客套总结',
      '每条建议需可执行，避免空洞形容词',
    ],
    format: '先用 1 句给出核心结论，再用编号列表分点说明（≤ 5 条，每条 ≤ 40 字）。',
  },
  coding: {
    constraints: [
      '禁止臆测未提供的语言版本、依赖版本或运行环境；缺失时先提问标注',
      '仅修复与问题直接相关的代码，禁止无理由重构无关逻辑',
      '禁止空泛解释与客套开场白',
    ],
    format: '① 根因（1–2 句）→ ② 最小改动代码块 / diff → ③ 边界风险与验证命令（≤ 3 条）。',
  },
  analysis: {
    constraints: [
      '严格仅基于给定材料作答；原文未提及的信息统一标注 [未说明]，禁止脑补',
      '区分「原文事实」与「推断判断」，避免迎合性表达',
      '省略背景复述与客套开场白',
    ],
    format: '① 一句话结论 → ② 关键发现表格（维度 | 依据原文 | 风险/缺口）→ ③ 待核实问题（≤ 3 条）。',
  },
  writing: {
    constraints: [
      '完整保留原始事实、金额、日期与专有名词，严禁擅自虚构承诺',
      '禁用夸张形容词与空洞客套句（如“非常荣幸”“敬请悉知”等）',
      '直接输出可发送成稿，不附带多版寒暄说明',
    ],
    format: '明确结构（主题/标题 + 正文分段 + 清晰行动项与截止时间），正文控制在目标字数上限内。',
  },
};

function cleanPromptText(input: string): string {
  let text = input.trim();
  for (const pattern of STRIP_PATTERNS) {
    text = text.replace(pattern, '');
  }
  // Clean orphaned punctuation & duplicated whitespace
  text = text
    .replace(/[，,]{2,}/g, '，')
    .replace(/[。]{2,}/g, '。')
    .replace(/^[，,、。\s]+/, '')
    .replace(/[，,、]+$/g, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return text || input.trim();
}

function summarizeLocalResult(score: number, issues: PromptIssue[]): string {
  const counts = {
    conflict: issues.filter((i) => i.type === 'conflict').length,
    redundant: issues.filter((i) => i.type === 'redundant_fluff').length,
    vague: issues.filter((i) => i.type === 'vague_term').length,
    missing: issues.filter(
      (i) => i.type === 'missing_format' || i.type === 'missing_constraint',
    ).length,
  };

  const parts: string[] = [];
  if (counts.conflict > 0) parts.push(`${counts.conflict} 处冲突`);
  if (counts.redundant > 0) parts.push(`${counts.redundant} 处冗余`);
  if (counts.vague > 0) parts.push(`${counts.vague} 个模糊词`);
  if (counts.missing > 0) parts.push(`${counts.missing} 项边界缺失`);

  if (parts.length === 0) {
    return `静态规则初评 ${score} 分，表达相对紧凑；可接入 LLM 做深度语义诊断。`;
  }
  return `检测到 ${parts.join('、')}，建议脱水去噪并补齐输出约束。`;
}

/**
 * Pure deterministic local PromptLint engine (zero API key required).
 * Always clearly labeled as `local` source in the UI.
 */
export function runLocalDiagnosis(rawInput: string, scenario: Scenario): DiagnosisResult {
  const input = rawInput.trim();
  const hints = runLocalLint(input, scenario);
  const score = computeLocalScore(input, hints);

  const severityOrder: Record<PromptIssue['type'], number> = {
    conflict: 0,
    missing_constraint: 1,
    missing_format: 2,
    redundant_fluff: 3,
    vague_term: 4,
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

  const coreCleaned = cleanPromptText(input);
  const conciseEnding = /[。！？.!?]$/.test(coreCleaned) ? '' : '。';
  const optimizedConcise = `${coreCleaned}${conciseEnding}${SCENARIO_CONCISE_SUFFIX[scenario]}`;

  const tpl = SCENARIO_STRICT_TEMPLATE[scenario];
  const placeholders = extractPlaceholders(input);
  const placeholderLine =
    placeholders.length > 0 ? `\n- 原样保留占位符：${placeholders.join('、')}` : '';

  const optimizedStrict = `任务目标：${coreCleaned}${conciseEnding}

约束条件：
${tpl.constraints.map((c) => `- ${c}`).join('\n')}${placeholderLine}

输出格式：
${tpl.format}`;

  return {
    score,
    summary: summarizeLocalResult(score, issues),
    issues,
    optimized_concise: optimizedConcise,
    optimized_strict: optimizedStrict,
  };
}
