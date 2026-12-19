export type Scenario = 'general' | 'coding' | 'analysis' | 'writing';

export type IssueType =
  | 'vague_term'          // 模糊词（如：尽量、详细、好好）
  | 'redundant_fluff'     // 冗余废话/无意义专家人设
  | 'missing_constraint'  // 缺少负面约束/防幻觉/防迎合要求
  | 'missing_format'      // 未指定输出结构或长度
  | 'conflict';           // 指令内部逻辑冲突

export interface PromptIssue {
  type: IssueType;
  quote: string | null;   // 原文中触发问题的片段，全局缺失时为 null
  reason: string;         // 问题诊断原因（简明犀利，不超过 40 字）
  suggestion: string;     // 具体修改建议
  ruleId?: string;        // 仅本地引擎/可修复项附带的规则标识（不影响 LLM JSON）
}

export interface DiagnosisResult {
  score: number;              // 0-100 提示词清晰度评分
  summary: string;            // 一句话总评
  issues: PromptIssue[];
  optimized_concise: string;  // 精简重构版（高信息密度，尽可能缩短）
  optimized_strict: string;   // 严谨约束版（明确边界、禁止废话、防偷懒/幻觉）
}

export interface ApiConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
}

export interface ApiProfile extends ApiConfig {
  id: string;
  label: string;
}

export type AnalysisSource = 'example' | 'local' | 'llm';

export interface AnalysisUsage {
  latencyMs?: number;
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
}

export interface HistoryItem {
  id: string;
  timestamp: number;
  input: string;
  scenario: Scenario;
  source: AnalysisSource;
  model?: string;
  usage?: AnalysisUsage;
  result: DiagnosisResult;
}

export interface LocalHint {
  id: string;
  ruleId: string;
  type: IssueType;
  label: string;
  quote: string | null;
  reason: string;
  suggestion: string;
  start?: number;
  end?: number;
}

export interface ExamplePrompt {
  id: string;
  title: string;
  tag: string;
  scenario: Scenario;
  input: string;
  result: DiagnosisResult;
}

export interface CompareEntry {
  profileId: string;
  label: string;
  model: string;
  status: 'loading' | 'success' | 'error';
  result?: DiagnosisResult;
  usage?: AnalysisUsage;
  error?: string;
}

export type ThemeMode = 'dark' | 'light';

export type EngineMode = 'native' | 'byok';

export type OutputTab = 'concise' | 'strict' | 'diff';
export type DiffTarget = 'concise' | 'strict';
export type DiffGranularity = 'word' | 'char';
export type DiffLayout = 'unified' | 'split';

export const SCENARIO_META: Record<
  Scenario,
  { label: string; shortLabel: string; description: string }
> = {
  general: {
    label: '通用问答',
    shortLabel: '通用',
    description: '口语提问、头脑风暴、信息检索',
  },
  coding: {
    label: '代码开发',
    shortLabel: '代码',
    description: '调试排错、重构审查、接口实现',
  },
  analysis: {
    label: '分析总结',
    shortLabel: '分析',
    description: '长文提炼、报告研判、数据对比',
  },
  writing: {
    label: '写作润色',
    shortLabel: '写作',
    description: '商务邮件、文案表达、结构改写',
  },
};

export const ISSUE_TYPE_META: Record<
  IssueType,
  {
    label: string;
    shortLabel: string;
    badgeClass: string;
    borderClass: string;
    dotClass: string;
    hintClass: string;
  }
> = {
  vague_term: {
    label: '模糊词',
    shortLabel: '模糊',
    badgeClass:
      'bg-amber-500/10 text-amber-700 border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
    borderClass: 'border-l-amber-500',
    dotClass: 'bg-amber-500 dark:bg-amber-400',
    hintClass:
      'bg-amber-500/10 text-amber-700 border-amber-500/25 hover:bg-amber-500/15 dark:text-amber-300',
  },
  redundant_fluff: {
    label: '冗余废话',
    shortLabel: '冗余',
    badgeClass:
      'bg-violet-500/10 text-violet-700 border-violet-500/30 dark:bg-violet-500/15 dark:text-violet-300 dark:border-violet-500/30',
    borderClass: 'border-l-violet-500',
    dotClass: 'bg-violet-500 dark:bg-violet-400',
    hintClass:
      'bg-violet-500/10 text-violet-700 border-violet-500/25 hover:bg-violet-500/15 dark:text-violet-300',
  },
  missing_constraint: {
    label: '缺失约束',
    shortLabel: '约束',
    badgeClass:
      'bg-orange-500/10 text-orange-700 border-orange-500/30 dark:bg-orange-500/15 dark:text-orange-300 dark:border-orange-500/30',
    borderClass: 'border-l-orange-500',
    dotClass: 'bg-orange-500 dark:bg-orange-400',
    hintClass:
      'bg-orange-500/10 text-orange-700 border-orange-500/25 hover:bg-orange-500/15 dark:text-orange-300',
  },
  missing_format: {
    label: '缺失格式',
    shortLabel: '格式',
    badgeClass:
      'bg-sky-500/10 text-sky-700 border-sky-500/30 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30',
    borderClass: 'border-l-sky-500',
    dotClass: 'bg-sky-500 dark:bg-sky-400',
    hintClass:
      'bg-sky-500/10 text-sky-700 border-sky-500/25 hover:bg-sky-500/15 dark:text-sky-300',
  },
  conflict: {
    label: '逻辑冲突',
    shortLabel: '冲突',
    badgeClass:
      'bg-rose-500/10 text-rose-700 border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30',
    borderClass: 'border-l-rose-500',
    dotClass: 'bg-rose-500 dark:bg-rose-400',
    hintClass:
      'bg-rose-500/10 text-rose-700 border-rose-500/25 hover:bg-rose-500/15 dark:text-rose-300',
  },
};
