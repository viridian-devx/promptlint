export type Locale = 'zh' | 'en';

export type ContentMode = 'article' | 'report' | 'email' | 'social' | 'opinion' | 'casual';

export type IssueType =
  | 'ai_framing'           // 客套首尾 / Chatbot framing
  | 'buzzword'             // 空洞大词 / Inflated buzzwords
  | 'throat_clearing'      // 过渡水词 / Throat-clearing fillers
  | 'hedging'              // 和稀泥 / Fence-sitting hedges
  | 'mechanical_structure'; // 机械排版 / Robotic structure & cadence

export interface CleanOptions {
  cutFraming: boolean;
  plainWords: boolean;
  cutFillers: boolean;
  cutHedging: boolean;
  stripFormatting: boolean;
  mergeToProse: boolean;
}

export const DEFAULT_CLEAN_OPTIONS: CleanOptions = {
  cutFraming: true,
  plainWords: true,
  cutFillers: true,
  cutHedging: true,
  stripFormatting: true,
  mergeToProse: false,
};

export interface TextIssue {
  type: IssueType;
  quote: string | null;   // Offending snippet from original text, or null if passage-level
  reason: string;         // Concise human-prose diagnosis
  suggestion: string;     // Concrete plain-language fix
  ruleId?: string;        // Local rule ID for deterministic fixing
}

export interface CleanResult {
  score: number;              // 0-100 human voice / readability score
  summary: string;            // Single-line verdict
  issues: TextIssue[];
  optimized_clean: string;    // Full de-slopped flowing prose
  optimized_light: string;    // Conservative light trim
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
  mode: ContentMode;
  source: AnalysisSource;
  model?: string;
  usage?: AnalysisUsage;
  result: CleanResult;
}

export interface SlopHint {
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

export interface ExampleSample {
  id: string;
  title: Record<Locale, string>;
  tag: Record<Locale, string>;
  mode: ContentMode;
  input: Record<Locale, string>;
  result: Record<Locale, CleanResult>;
}

export interface CompareEntry {
  profileId: string;
  label: string;
  model: string;
  status: 'loading' | 'success' | 'error';
  result?: CleanResult;
  usage?: AnalysisUsage;
  error?: string;
}

export type ThemeMode = 'dark' | 'light';

export type EngineMode = 'native' | 'byok';

export type OutputTab = 'issues' | 'clean' | 'light' | 'diff';
export type DiffTarget = 'clean' | 'light';
export type DiffGranularity = 'word' | 'char';
export type DiffLayout = 'unified' | 'split';

export const ISSUE_TYPE_STYLE: Record<
  IssueType,
  {
    textClass: string;
    badgeClass: string;
    dotClass: string;
    chipClass: string;
  }
> = {
  ai_framing: {
    textClass: 'text-[#c9373d] dark:text-[#f27c80]',
    badgeClass:
      'border-[#e5484d]/25 bg-[#e5484d]/[0.08] text-[#b4292e] dark:text-[#f58a8d]',
    dotClass: 'bg-[#e5484d]',
    chipClass:
      'border-[#e5484d]/20 bg-[#e5484d]/[0.06] text-[#a5282c] hover:bg-[#e5484d]/[0.12] dark:text-[#f5979a]',
  },
  hedging: {
    textClass: 'text-[#9e6a03] dark:text-[#e9bd5c]',
    badgeClass:
      'border-[#d99b1e]/30 bg-[#d99b1e]/[0.08] text-[#8a5b00] dark:text-[#ecc368]',
    dotClass: 'bg-[#d99b1e]',
    chipClass:
      'border-[#d99b1e]/25 bg-[#d99b1e]/[0.06] text-[#825600] hover:bg-[#d99b1e]/[0.12] dark:text-[#ecc977]',
  },
  buzzword: {
    textClass: 'text-[#555cc9] dark:text-[#a4acf8]',
    badgeClass:
      'border-[#6e77df]/28 bg-[#6e77df]/[0.08] text-[#454cb5] dark:text-[#abb2f9]',
    dotClass: 'bg-[#6e77df]',
    chipClass:
      'border-[#6e77df]/22 bg-[#6e77df]/[0.06] text-[#4349ad] hover:bg-[#6e77df]/[0.12] dark:text-[#b4bbfa]',
  },
  throat_clearing: {
    textClass: 'text-[#b44c2e] dark:text-[#f0a084]',
    badgeClass:
      'border-[#d96b47]/28 bg-[#d96b47]/[0.08] text-[#a44124] dark:text-[#f0a68b]',
    dotClass: 'bg-[#d96b47]',
    chipClass:
      'border-[#d96b47]/22 bg-[#d96b47]/[0.06] text-[#9b3d22] hover:bg-[#d96b47]/[0.12] dark:text-[#f2ae96]',
  },
  mechanical_structure: {
    textClass: 'text-[#2b6cb0] dark:text-[#86bcf5]',
    badgeClass:
      'border-[#3b82d6]/28 bg-[#3b82d6]/[0.08] text-[#235d99] dark:text-[#8fc1f6]',
    dotClass: 'bg-[#3b82d6]',
    chipClass:
      'border-[#3b82d6]/22 bg-[#3b82d6]/[0.06] text-[#225891] hover:bg-[#3b82d6]/[0.12] dark:text-[#98c6f7]',
  },
};
