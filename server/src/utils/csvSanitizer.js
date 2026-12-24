/**
 * Sanitize cell values for CSV / Excel exports to prevent Formula Injection (CSV Injection).
 * If a cell starts with =, +, -, @, \t, or \r, prefix with a single quote.
 */
export function sanitizeFormula(value) {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  if (/^[=+\-@\t\r]/.test(trimmed)) {
    return `'${value}`;
  }
  return value;
}

/**
 * Sanitize an entire object of row values.
 */
export function sanitizeRow(row) {
  const sanitized = {};
  for (const [key, val] of Object.entries(row)) {
    sanitized[key] = sanitizeFormula(val);
  }
  return sanitized;
}
