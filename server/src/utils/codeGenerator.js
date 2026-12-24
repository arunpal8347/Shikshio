/**
 * Compute the next sequential identifier (e.g. GW-2026-004 or TCH-002)
 * based on existing codes in the current school.
 */
export function computeNextSequenceCode(existingCodes = [], defaultPrefix = 'CODE-') {
  let maxNum = 0;
  let bestPrefix = defaultPrefix;
  let padLen = 3;

  for (const raw of existingCodes) {
    if (!raw || typeof raw !== 'string') continue;
    const trimmed = raw.trim();
    const match = trimmed.match(/^(.*?)(\d+)$/);
    if (!match) continue;
    const num = parseInt(match[2], 10);
    if (!isNaN(num) && num >= maxNum) {
      maxNum = num;
      bestPrefix = match[1] || defaultPrefix;
      padLen = Math.max(3, match[2].length);
    }
  }

  return `${bestPrefix}${String(maxNum + 1).padStart(padLen, '0')}`;
}
