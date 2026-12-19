import type { Locale } from './types';

export interface ReadabilityStats {
  chars: number;
  words: number;
  sentences: number;
  avgSentenceLength: number;
  readSeconds: number;
  readLabel: string;
}

/**
 * Computes reader-facing metrics (estimated reading time & average sentence length)
 * for Chinese and English prose.
 */
export function computeReadability(rawText: string, locale: Locale = 'zh'): ReadabilityStats {
  const text = rawText.trim();
  if (!text) {
    return {
      chars: 0,
      words: 0,
      sentences: 0,
      avgSentenceLength: 0,
      readSeconds: 0,
      readLabel: locale === 'en' ? '0s' : '0 秒',
    };
  }

  const chars = text.length;
  const cjkChars = (text.match(/[\u3400-\u4dbf\u4e00-\u9fff]/g) ?? []).length;
  const latinWords = (text.replace(/[\u3400-\u4dbf\u4e00-\u9fff]/g, ' ').match(/[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g) ?? []).length;
  const isZhDominant = cjkChars >= 4 && cjkChars * 2 >= latinWords * 3;

  // Reading pace: ~350 CJK chars/min, ~220 English words/min
  const readMinutes = cjkChars / 350 + latinWords / 220;
  const readSeconds = Math.max(1, Math.round(readMinutes * 60));

  const sentenceChunks = text
    .split(/[。！？!?；;\n]+|(?<!\d)\.(?!\d)(?=\s|$)/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2);
  const sentences = Math.max(1, sentenceChunks.length);

  const avgSentenceLength = isZhDominant
    ? Math.round(
        sentenceChunks.reduce((sum, s) => sum + s.replace(/\s+/g, '').length, 0) / sentences,
      )
    : Math.round(
        sentenceChunks.reduce((sum, s) => {
          const w = s.match(/[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g) ?? [];
          return sum + w.length;
        }, 0) / sentences,
      );

  let readLabel: string;
  if (readSeconds < 60) {
    readLabel = locale === 'en' ? `${readSeconds}s` : `${readSeconds} 秒`;
  } else {
    const mins = Math.floor(readSeconds / 60);
    const secs = readSeconds % 60;
    if (locale === 'en') {
      readLabel = secs >= 15 ? `${mins}m ${secs}s` : `${mins}m`;
    } else {
      readLabel = secs >= 15 ? `${mins} 分 ${secs} 秒` : `${mins} 分钟`;
    }
  }

  return {
    chars,
    words: isZhDominant ? cjkChars + latinWords : latinWords + cjkChars,
    sentences,
    avgSentenceLength,
    readSeconds,
    readLabel,
  };
}
