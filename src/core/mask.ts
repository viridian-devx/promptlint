/**
 * Masks code blocks, inline backticks, URLs, and quoted source literals with equal-length spaces
 * (preserving newlines and character offsets) so slop rules never corrupt code, links, or meta-quotes.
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
  // 4. Quoted source literals / meta-quotes (avoiding English apostrophes in contractions)
  /“[^”\n]{2,}”|「[^」\n]{2,}」|『[^』\n]{2,}』|"[^"\n]{2,}"|‘[^’\n]{1,60}’|(?<![A-Za-z0-9])'[^'\n]{2,60}'(?![A-Za-z0-9])/g,
];

export function maskProtectedSpans(raw: string): string {
  let masked = raw;
  for (const pattern of PROTECTED_PATTERNS) {
    pattern.lastIndex = 0;
    masked = masked.replace(pattern, (seg) => blankKeepNewlines(seg));
  }
  return masked;
}
