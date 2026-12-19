import { detectTextLocale } from './i18n';
import type { Locale } from './types';

export interface ReadabilityStats {
  chars: number;
  words: number;
  sentences: number;
  avgSentenceLength: number; // chars for ZH, words for EN
  readSeconds: number;
  readLabel: string;
}

export function computeReadability(text: string, fallbackLocale: Locale = 'zh'): ReadabilityStats {
  const trimmed = text.trim();
  if (!trimmed) {
    return {
      chars: 0,
      words: 0,
      sentences: 0,
      avgSentenceLength: 0,
      readSeconds: 0,
      readLabel: fallbackLocale === 'en' ? '0s' : '0 秒',
    };
  }

  const locale = detectTextLocale(trimmed, fallbackLocale);
  const chars = trimmed.length;
  const cjkChars = (trimmed.match(/[\u3400-\u4dbf\u4e00-\u9fff]/g) ?? []).length;
  const latinWords = (trimmed.match(/[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g) ?? []).length;
  const words = locale === 'zh' ? cjkChars + latinWords : latinWords;

  const sentenceChunks = trimmed
    .split(/(?<=[。！？.!?])\s+|\n{2,}/)
    .map((s) => s.trim())
    .filter((s) => s.replace(/[\s，,。！？.!?]/g, '').length > 0);
  const sentences = Math.max(1, sentenceChunks.length);

  // Average reading speed: ~380 Chinese chars/min, ~220 English words/min
  const readSeconds =
    locale === 'zh'
      ? Math.max(1, Math.round((cjkChars / 380 + latinWords / 220) * 60))
      : Math.max(1, Math.round((latinWords / 220) * 60));

  const readLabel =
    readSeconds < 60
      ? locale === 'en'
        ? `${readSeconds}s`
        : `${readSeconds} 秒`
      : locale === 'en'
        ? `${(readSeconds / 60).toFixed(1)}m`
        : `${(readSeconds / 60).toFixed(1)} 分钟`;

  const avgSentenceLength =
    locale === 'zh' ? Math.round(chars / sentences) : Math.round(latinWords / sentences);

  return {
    chars,
    words,
    sentences,
    avgSentenceLength,
    readSeconds,
    readLabel,
  };
}
