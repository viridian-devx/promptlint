import { buildSystemPrompt, buildUserPrompt } from './prompts';
import { runLocalLint } from './rules';
import type { LocalHint, PromptIssue, Scenario } from './types';

export interface ConstraintChip {
  id: string;
  label: string;
  category: 'constraint' | 'format';
  snippet: string;
  detect: RegExp;
}

export const CONSTRAINT_CHIPS: ConstraintChip[] = [
  {
    id: 'no-hallucination',
    label: '禁编造',
    category: 'constraint',
    snippet: '约束：不确定或缺少前提处直接说明，严禁编造。',
    detect: /严禁编造|禁止编造|不确定或缺少前提处直接说明/,
  },
  {
    id: 'no-fluff',
    label: '禁客套',
    category: 'constraint',
    snippet: '约束：省略客套开场白与收尾总结，直入主题。',
    detect: /省略客套开场白|不要客套/,
  },
  {
    id: 'source-only',
    label: '仅据原文',
    category: 'constraint',
    snippet: '约束：严格仅基于给定材料作答，未提及项标注[未说明]。',
    detect: /严格仅基于给定材料|仅基于给定材料/,
  },
  {
    id: 'minimal-diff',
    label: '最小改动',
    category: 'constraint',
    snippet: '约束：仅修改与问题直接相关的部分，禁止无理由重构无关内容。',
    detect: /禁止无理由重构|仅修改与问题直接相关/,
  },
  {
    id: 'format-bullets',
    label: '分点列表',
    category: 'format',
    snippet: '格式：用编号列表分点输出（≤ 5 条，每条 ≤ 40 字）。',
    detect: /编号列表分点输出|分点列表（≤ 5/,
  },
  {
    id: 'format-table',
    label: '表格输出',
    category: 'format',
    snippet: '格式：使用 Markdown 表格呈现关键维度与依据。',
    detect: /Markdown 表格呈现/,
  },
  {
    id: 'format-json',
    label: 'JSON 格式',
    category: 'format',
    snippet: '格式：仅输出合法 JSON，不含额外解释文字。',
    detect: /仅输出合法 JSON/,
  },
  {
    id: 'format-short',
    label: '限 200 字',
    category: 'format',
    snippet: '格式：正文控制在 200 字以内。',
    detect: /200 字以内/,
  },
];

const SCENARIO_FORMAT_PATCH: Record<Scenario, string> = {
  general: '格式：先给 1 句结论，再用编号列表分点说明（≤ 5 条，每条 ≤ 40 字）。',
  coding: '格式：① 根因（1–2 句）→ ② 最小改动代码块/diff → ③ 验证步骤（≤ 3 条）。',
  analysis: '格式：① 一句话结论 → ② 关键指标 Markdown 表格 → ③ 待核实项（≤ 3 条）。',
  writing: '格式：含主题/标题与正文分段，正文控制在目标字数上限内。',
};

const SCENARIO_CONSTRAINT_PATCH: Record<Scenario, string> = {
  general: '约束：不确定处直接说明，严禁编造；省略客套开场白与收尾总结。',
  coding: '约束：勿臆测未提供的依赖版本或环境；禁止无理由重构无关代码；省略客套开场白。',
  analysis: '约束：严格仅基于给定材料，未提及项标注[未说明]，禁止脑补；省略客套开场白。',
  writing: '约束：保留所有原始事实/金额/日期，禁用空洞套话与夸张形容词；省略寒暄说明。',
};

const DELETE_RULE_IDS = new Set([
  'persona-years-zh',
  'persona-world-class-zh',
  'persona-senior-zh',
  'fluff-think-hard-zh',
  'fluff-polite-zh',
  'persona-en',
  'fluff-en',
]);

const CONFLICT_PATCH: Record<string, string> = {
  'conflict-length':
    '优先级约定：先用 1 句给核心结论，再附必要完整代码/细节；不要逐行啰嗦解释。',
  'conflict-tone':
    '语气策略：措辞礼貌客观无指责，但明确写出逾期事实、截止日期与下一步处理节点。',
  'conflict-code-only':
    '输出范围：优先输出完整代码块，仅在下方补充 ≤ 3 行关键原理说明。',
};

const VAGUE_REPLACEMENTS: Array<[RegExp, string]> = [
  [/尽量/g, ''],
  [/尽可能全面/g, '覆盖核心维度（3–5 点）'],
  [/尽可能/g, ''],
  [/详细一点|详尽一点/g, '分点说明关键依据'],
  [/不要遗漏任何细节/g, '聚焦关键要点'],
  [/差不多就行|差不多/g, ''],
  [/大概/g, '按核心要点'],
  [/好好(?:写|改|看|弄|分析|整理)?/g, '准确清晰地处理'],
  [/最好/g, '必须'],
  [/专业一点|高级一点/g, '面向专业读者、禁用空洞形容词'],
  [/高情商(?:一点)?/g, '礼貌客观且边界清晰'],
  [/通俗易懂(?:一点)?/g, '面向非技术读者、用简短句说明'],
  [/帮我润色(?:一下)?|优化一下|改好一点|完善一下|提升一下/g, '改写并提升清晰度（保留原事实与术语）'],
  [/帮我看看/g, '定位问题'],
  [/帮我写一下/g, '撰写'],
  [/简单介绍(?:一下)?/g, '概括核心要点'],
  [/等等|之类的|什么的/g, '（仅限上述项）'],
  [/\bas much as possible\b/gi, ''],
  [/\bas detailed as possible\b/gi, 'covering the key points concisely'],
  [/\bmaybe\b/gi, ''],
  [/\bsomehow\b/gi, ''],
  [/\bmake it better\b/gi, 'improve clarity while preserving facts'],
  [/\bprofessional tone\b/gi, 'direct, jargon-accurate tone with no fluff'],
  [/\bbest possible\b/gi, 'accurate and concise'],
];

function tidyPunctuation(text: string): string {
  return text
    .replace(/[，,、]{2,}/g, '，')
    .replace(/([：:])\s*[，,、]+/g, '$1')
    .replace(/^[，,、。\s]+/, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/[，,]\s*([。！？；])/g, '$1')
    .replace(/[，,]\s*(\n|$)/g, '$1')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function replaceVaguePhrase(phrase: string): string {
  for (const [pattern, replacement] of VAGUE_REPLACEMENTS) {
    pattern.lastIndex = 0;
    if (pattern.test(phrase)) {
      pattern.lastIndex = 0;
      return phrase.replace(pattern, replacement);
    }
  }
  return phrase;
}

function appendUniqueLine(text: string, line: string): string {
  const trimmed = text.trimEnd();
  if (!trimmed) return line;
  if (trimmed.includes(line)) return trimmed;
  return `${trimmed}\n${line}`;
}

export function getFixLabel(ruleId: string | undefined, type: PromptIssue['type']): string | null {
  if (!ruleId) return null;
  if (DELETE_RULE_IDS.has(ruleId)) return '删除冗余';
  if (ruleId === 'missing-format-global') return '补全格式';
  if (ruleId === 'missing-constraint-global') return '补全约束';
  if (CONFLICT_PATCH[ruleId]) return '消解冲突';
  if (type === 'vague_term') return '收紧表述';
  return null;
}

/**
 * Applies a single deterministic fix (`eslint --fix` style) for a local hint.
 */
export function applyHintFix(
  input: string,
  scenario: Scenario,
  hint: Pick<LocalHint, 'ruleId' | 'type' | 'quote' | 'start' | 'end'>,
): string {
  const ruleId = hint.ruleId;

  if (ruleId === 'missing-format-global') {
    return appendUniqueLine(input, SCENARIO_FORMAT_PATCH[scenario]);
  }
  if (ruleId === 'missing-constraint-global') {
    return appendUniqueLine(input, SCENARIO_CONSTRAINT_PATCH[scenario]);
  }
  if (CONFLICT_PATCH[ruleId]) {
    return appendUniqueLine(input, CONFLICT_PATCH[ruleId]);
  }

  // Locate target slice using offsets first, falling back to exact quote match
  let start = typeof hint.start === 'number' ? hint.start : -1;
  let end = typeof hint.end === 'number' ? hint.end : -1;
  if ((start < 0 || end <= start) && hint.quote) {
    const idx = input.indexOf(hint.quote);
    if (idx !== -1) {
      start = idx;
      end = idx + hint.quote.length;
    }
  }

  if (start < 0 || end <= start) {
    return input;
  }

  const originalSlice = input.slice(start, end);
  let replacement = originalSlice;

  if (DELETE_RULE_IDS.has(ruleId)) {
    replacement = '';
  } else if (hint.type === 'vague_term') {
    replacement = replaceVaguePhrase(originalSlice);
  } else {
    return input;
  }

  const next = `${input.slice(0, start)}${replacement}${input.slice(end)}`;
  return tidyPunctuation(next) || input;
}

/**
 * Finds and applies a fix for an issue displayed in DiagnosisPanel.
 */
export function applyIssueFix(
  input: string,
  scenario: Scenario,
  issue: PromptIssue,
): string {
  const hints = runLocalLint(input, scenario);

  // Direct ruleId match first
  if (issue.ruleId) {
    const exact = hints.find(
      (h) => h.ruleId === issue.ruleId && (!issue.quote || h.quote === issue.quote),
    );
    if (exact) return applyHintFix(input, scenario, exact);
    return applyHintFix(input, scenario, {
      ruleId: issue.ruleId,
      type: issue.type,
      quote: issue.quote,
    });
  }

  // Fallback: match by quote or missing global type (helps even on example/LLM issues!)
  if (issue.type === 'missing_format') {
    return appendUniqueLine(input, SCENARIO_FORMAT_PATCH[scenario]);
  }
  if (issue.type === 'missing_constraint') {
    return appendUniqueLine(input, SCENARIO_CONSTRAINT_PATCH[scenario]);
  }
  const byQuote = issue.quote
    ? hints.find((h) => h.quote === issue.quote || (issue.quote && h.quote && issue.quote.includes(h.quote)))
    : undefined;
  if (byQuote) return applyHintFix(input, scenario, byQuote);

  return input;
}

export function canFixIssue(issue: PromptIssue): boolean {
  if (issue.ruleId && getFixLabel(issue.ruleId, issue.type)) return true;
  if (issue.type === 'missing_format' || issue.type === 'missing_constraint') return true;
  return false;
}

/**
 * Runs deterministic `eslint --fix` across all auto-fixable hints in one click.
 */
export function fixAllHints(
  input: string,
  scenario: Scenario,
): { text: string; appliedCount: number } {
  let current = input.trim();
  if (!current) return { text: '', appliedCount: 0 };

  let appliedCount = 0;

  // 1. Apply span-based edits in reverse offset order so indexes never shift
  const initialHints = runLocalLint(current, scenario);
  const spanHints = initialHints
    .filter((h) => typeof h.start === 'number' && typeof h.end === 'number')
    .sort((a, b) => (b.start ?? 0) - (a.start ?? 0));

  const usedReplacements = new Set<string>();

  for (const hint of spanHints) {
    const start = hint.start!;
    const end = hint.end!;
    const originalSlice = current.slice(start, end);
    let replacement = DELETE_RULE_IDS.has(hint.ruleId)
      ? ''
      : hint.type === 'vague_term'
        ? replaceVaguePhrase(originalSlice)
        : originalSlice;

    if (replacement && usedReplacements.has(replacement)) {
      replacement = '';
    } else if (replacement) {
      usedReplacements.add(replacement);
      const afterChar = current[end] ?? '';
      if (
        afterChar &&
        !/[\s，,。！？；：、)）\]】]/.test(afterChar) &&
        !/[，,。！？；：、]$/.test(replacement) &&
        replacement.length >= 6 &&
        /分点|覆盖核心/.test(replacement)
      ) {
        replacement = `${replacement}，`;
      }
    }

    if (replacement !== originalSlice) {
      current = `${current.slice(0, start)}${replacement}${current.slice(end)}`;
      appliedCount++;
    }
  }

  current = tidyPunctuation(current);

  // 2. Re-evaluate remaining conflicts and missing global sections
  const afterSpanHints = runLocalLint(current, scenario);
  const seenGlobal = new Set<string>();
  for (const hint of afterSpanHints) {
    if (seenGlobal.has(hint.ruleId)) continue;
    if (hint.ruleId === 'missing-format-global') {
      current = appendUniqueLine(current, SCENARIO_FORMAT_PATCH[scenario]);
      seenGlobal.add(hint.ruleId);
      appliedCount++;
    } else if (hint.ruleId === 'missing-constraint-global') {
      current = appendUniqueLine(current, SCENARIO_CONSTRAINT_PATCH[scenario]);
      seenGlobal.add(hint.ruleId);
      appliedCount++;
    } else if (CONFLICT_PATCH[hint.ruleId]) {
      current = appendUniqueLine(current, CONFLICT_PATCH[hint.ruleId]);
      seenGlobal.add(hint.ruleId);
      appliedCount++;
    }
  }

  return { text: current.trim(), appliedCount };
}

/**
 * Toggles a constraint/format builder chip directly inside the prompt text.
 */
export function toggleConstraintChip(input: string, chip: ConstraintChip): string {
  const lines = input.split(/\r?\n/);
  if (chip.detect.test(input)) {
    const filtered = lines.filter((line) => !chip.detect.test(line));
    return filtered.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }
  return appendUniqueLine(input, chip.snippet);
}

/**
 * Packages PromptLint's strict compiler prompt + the user's raw prompt into a single
 * copy-ready bundle for free web AI chats (ChatGPT / DeepSeek / Claude / Gemini).
 */
export function buildMetaPromptBundle(rawPrompt: string, scenario: Scenario): string {
  const system = buildSystemPrompt(scenario);
  const user = buildUserPrompt(rawPrompt.trim(), scenario);
  return `${system}

---

${user}`;
}
