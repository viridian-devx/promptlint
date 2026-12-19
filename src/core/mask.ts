/**
 * Masks protected regions with equal-length spaces (preserving newlines and character offsets)
 * so lint regexes and auto-fixers never mutate user code, URLs, placeholders, or quoted source text.
 */
function blankKeepNewlines(segment: string): string {
  return segment.replace(/[^\n]/g, ' ');
}

const PROTECTED_PATTERNS: RegExp[] = [
  // 1. Triple-backtick fenced code blocks (including unclosed trailing fences)
  /```[\s\S]*?(?:```|$)/g,
  // 2. Inline single-backtick code spans
  /`[^`\n]+`/g,
  // 3. Template placeholders ({{var}}, {var}, [paste ...], <tag>)
  /\{\{[^{}\n]{1,60}\}\}|\{[A-Za-z_][A-Za-z0-9_]{0,40}\}|\[(?:粘贴|输入|此处|填入|替换|上传|附上|请填写|paste|insert|your|describe)[^\]\n]{0,40}\]/gi,
  // 4. URLs (protect query params like ?maybe=1&thank=you)
  /https?:\/\/[^\s<>"')）\]]+/gi,
  // 5. Quoted source literals in Chinese & English (≥ 4 chars inside quotes)
  /“[^”\n]{4,}”|「[^」\n]{4,}」|『[^』\n]{4,}』|"[^"\n]{4,}"/g,
];

export function maskProtectedSpans(raw: string): string {
  let masked = raw;
  for (const pattern of PROTECTED_PATTERNS) {
    pattern.lastIndex = 0;
    masked = masked.replace(pattern, (seg) => blankKeepNewlines(seg));
  }
  return masked;
}
