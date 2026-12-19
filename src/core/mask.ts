/**
 * Masks code blocks, inline backticks, and URLs with equal-length spaces
 * (preserving newlines and character offsets) so prose slop rules never corrupt code or links.
 * Intentionally does NOT mask quoted prose so AI buzzwords inside quotes remain detectable.
 */
function blankKeepNewlines(segment: string): string {
  return segment.replace(/[^\n]/g, ' ');
}

const PROTECTED_PATTERNS: RegExp[] = [
  // 1. Triple-backtick fenced code blocks (including unclosed trailing fences)
  /```[\s\S]*?(?:```|$)/g,
  // 2. Inline single-backtick code spans
  /`[^`\n]+`/g,
  // 3. URLs (protect query parameters from false-positive matches)
  /https?:\/\/[^\s<>"')）\]]+/gi,
];

export function maskProtectedSpans(raw: string): string {
  let masked = raw;
  for (const pattern of PROTECTED_PATTERNS) {
    pattern.lastIndex = 0;
    masked = masked.replace(pattern, (seg) => blankKeepNewlines(seg));
  }
  return masked;
}
