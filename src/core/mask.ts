/**
 * Masks protected regions with equal-length spaces (preserving newlines and character offsets)
 * so slop detection and cleaning never corrupt code blocks, URLs, or inline verbatim code.
 */
function blankKeepNewlines(segment: string): string {
  return segment.replace(/[^\n]/g, ' ');
}

const PROTECTED_PATTERNS: RegExp[] = [
  /```[\s\S]*?(?:```|$)/g,
  /`[^`\n]+`/g,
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
