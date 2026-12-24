/**
 * Security sanitization helpers for regex search queries, HTML email bodies, and URLs.
 */

/**
 * Escapes special RegExp metacharacters to prevent ReDoS & regex injection in MongoDB $regex queries.
 */
export function escapeRegex(str) {
  return String(str ?? '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Escapes HTML special characters to prevent Stored XSS / HTML injection in generated emails.
 */
export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Allows only safe http/https URLs (blocks javascript:, data:, vbscript: XSS schemes).
 */
export function isSafeHttpUrl(val) {
  if (!val) return true;
  try {
    const parsed = new URL(val);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}
