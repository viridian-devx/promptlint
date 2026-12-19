import { computeDiffMetrics, formatDeltaPercent } from './diff';
import { ISSUE_LABELS, MODE_LABELS, SOURCE_LABELS } from './i18n';
import type { AnalysisSource, CleanResult, ContentMode, Locale } from './types';

export interface ExportOptions {
  input: string;
  mode: ContentMode;
  source: AnalysisSource;
  model?: string;
  locale: Locale;
  result: CleanResult;
}

export function buildMarkdownReport({
  input,
  mode,
  source,
  model,
  locale,
  result,
}: ExportOptions): string {
  const metrics = computeDiffMetrics(input, result.optimized_clean, locale);
  const lightMetrics = computeDiffMetrics(input, result.optimized_light, locale);
  const dateStr = new Date().toLocaleString(locale === 'en' ? 'en-US' : 'zh-CN', {
    hour12: false,
  });

  if (locale === 'en') {
    const issueLines =
      result.issues.length === 0
        ? '_No obvious AI slop detected._'
        : [
            '| Type | Snippet | Why | Fix |',
            '| --- | --- | --- | --- |',
            ...result.issues.map((issue) => {
              const label = ISSUE_LABELS.en[issue.type]?.label ?? issue.type;
              const quote = issue.quote ? `\`${escapeCell(issue.quote)}\`` : '_(passage)_';
              return `| ${label} | ${quote} | ${escapeCell(issue.reason)} | ${escapeCell(issue.suggestion)} |`;
            }),
          ].join('\n');

    return `# SlopClean Report

- **Date**: ${dateStr}
- **Genre**: ${MODE_LABELS.en[mode].label}
- **Engine**: ${SOURCE_LABELS.en[source]}${model ? ` (\`${model}\`)` : ''}
- **Voice Score**: **${result.score} / 100**
- **Summary**: ${result.summary}
- **Trim**: ${metrics.originalChars} → ${metrics.cleanedChars} chars (${formatDeltaPercent(metrics.charDeltaPct)}) · Read time ${metrics.originalReadLabel} → ${metrics.cleanedReadLabel}

## Original

${input}

## Detected AI Tells (${result.issues.length})

${issueLines}

## Clean Prose (${formatDeltaPercent(metrics.charDeltaPct)})

${result.optimized_clean}

## Light Trim (${formatDeltaPercent(lightMetrics.charDeltaPct)})

${result.optimized_light}
`;
  }

  const issueLines =
    result.issues.length === 0
      ? '_未检测到明显 AI 腔或水词。_'
      : [
          '| 类型 | 原文片段 | 原因 | 建议 |',
          '| --- | --- | --- | --- |',
          ...result.issues.map((issue) => {
            const label = ISSUE_LABELS.zh[issue.type]?.label ?? issue.type;
            const quote = issue.quote ? `\`${escapeCell(issue.quote)}\`` : '_(整段)_';
            return `| ${label} | ${quote} | ${escapeCell(issue.reason)} | ${escapeCell(issue.suggestion)} |`;
          }),
        ].join('\n');

  return `# SlopClean 去味报告

- **时间**：${dateStr}
- **文体**：${MODE_LABELS.zh[mode].label}
- **引擎**：${SOURCE_LABELS.zh[source]}${model ? ` (\`${model}\`)` : ''}
- **人感分**：**${result.score} / 100**
- **总评**：${result.summary}
- **删减**：${metrics.originalChars} → ${metrics.cleanedChars} 字（${formatDeltaPercent(metrics.charDeltaPct)}）· 阅读时长 ${metrics.originalReadLabel} → ${metrics.cleanedReadLabel}

## 原文

${input}

## 检出的 AI 腔与水词（${result.issues.length} 处）

${issueLines}

## 去噪正文（${formatDeltaPercent(metrics.charDeltaPct)}）

${result.optimized_clean}

## 轻修版（${formatDeltaPercent(lightMetrics.charDeltaPct)}）

${result.optimized_light}
`;
}

function escapeCell(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

export function downloadMarkdownFile(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
