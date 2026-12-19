import { diffChars, diffWordsWithSpace, type Change } from 'diff';
import { computeReadability } from './readability';
import { countChars, estimateTokens } from './tokens';
import type { DiffGranularity, Locale } from './types';

export interface DiffMetrics {
  originalChars: number;
  cleanedChars: number;
  charDelta: number;
  charDeltaPct: number;
  originalTokens: number;
  cleanedTokens: number;
  tokenDeltaPct: number;
  originalReadLabel: string;
  cleanedReadLabel: string;
  droppedNumbers: string[];
}

function extractKeyNumbers(text: string): string[] {
  const matches = text.match(/(?:[$¥€£]?\d+(?:[.,]\d+)?%?(?:\s?(?:亿|万|千|元|块|ms|s|x|X))?)/g) ?? [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const m of matches) {
    const clean = m.trim();
    if (clean.length < 2 && !/^\d%$/.test(clean)) continue;
    if (!seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
    }
  }
  return out;
}

export function computeDiff(
  original: string,
  cleaned: string,
  granularity: DiffGranularity = 'word',
): Change[] {
  return granularity === 'char'
    ? diffChars(original, cleaned)
    : diffWordsWithSpace(original, cleaned);
}

export function computeDiffMetrics(
  original: string,
  cleaned: string,
  locale: Locale = 'zh',
): DiffMetrics {
  const originalChars = countChars(original);
  const cleanedChars = countChars(cleaned);
  const charDelta = cleanedChars - originalChars;
  const charDeltaPct =
    originalChars === 0 ? 0 : Math.round((charDelta / originalChars) * 100);

  const originalTokens = estimateTokens(original);
  const cleanedTokens = estimateTokens(cleaned);
  const tokenDeltaPct =
    originalTokens === 0
      ? 0
      : Math.round(((cleanedTokens - originalTokens) / originalTokens) * 100);

  const origRead = computeReadability(original, locale);
  const cleanRead = computeReadability(cleaned, locale);

  const droppedNumbers = extractKeyNumbers(original).filter((n) => !cleaned.includes(n));

  return {
    originalChars,
    cleanedChars,
    charDelta,
    charDeltaPct,
    originalTokens,
    cleanedTokens,
    tokenDeltaPct,
    originalReadLabel: origRead.readLabel,
    cleanedReadLabel: cleanRead.readLabel,
    droppedNumbers,
  };
}

export function formatDeltaPercent(pct: number): string {
  return pct > 0 ? `+${pct}%` : `${pct}%`;
}
