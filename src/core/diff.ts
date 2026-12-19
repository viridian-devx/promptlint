import { diffChars, diffWordsWithSpace, type Change } from 'diff';
import type { DiffGranularity } from './types';
import { countChars, estimateTokens, extractPlaceholders } from './tokens';

export interface DiffMetrics {
  originalChars: number;
  optimizedChars: number;
  charDelta: number;
  charDeltaPct: number; // negative means shorter (e.g. -42)
  originalTokens: number;
  optimizedTokens: number;
  tokenDelta: number;
  tokenDeltaPct: number;
  missingPlaceholders: string[];
}

export function computeDiff(
  original: string,
  optimized: string,
  granularity: DiffGranularity = 'word',
): Change[] {
  if (granularity === 'char') {
    return diffChars(original, optimized);
  }
  return diffWordsWithSpace(original, optimized);
}

export function computeDiffMetrics(original: string, optimized: string): DiffMetrics {
  const originalChars = countChars(original);
  const optimizedChars = countChars(optimized);
  const charDelta = optimizedChars - originalChars;
  const charDeltaPct =
    originalChars === 0 ? 0 : Math.round((charDelta / originalChars) * 100);

  const originalTokens = estimateTokens(original);
  const optimizedTokens = estimateTokens(optimized);
  const tokenDelta = optimizedTokens - originalTokens;
  const tokenDeltaPct =
    originalTokens === 0 ? 0 : Math.round((tokenDelta / originalTokens) * 100);

  const originalPlaceholders = extractPlaceholders(original);
  const missingPlaceholders = originalPlaceholders.filter((ph) => !optimized.includes(ph));

  return {
    originalChars,
    optimizedChars,
    charDelta,
    charDeltaPct,
    originalTokens,
    optimizedTokens,
    tokenDelta,
    tokenDeltaPct,
    missingPlaceholders,
  };
}

export function formatDeltaPercent(pct: number): string {
  if (pct > 0) return `+${pct}%`;
  return `${pct}%`;
}
