/**
 * PII redaction module.
 *
 * redactObject deep-clones any value and masks sensitive banking/identity
 * fields so they never appear in logs or MCP responses.
 */

/**
 * Sensitive keys to redact (canonical snake_case form).
 * Keys are matched case-insensitively and camelCase variants are normalised
 * to snake_case before comparison.
 */
const SENSITIVE_KEYS = new Set([
  "account_number",
  "routing_number",
  "iban",
  "bic",
  "swift",
  "tax_identification_number",
  "ein",
  "ssn",
  "bank_account_number",
  "full_account_number",
  "birth_date",
  "date_of_birth",
]);

/** Convert camelCase / PascalCase to snake_case for uniform matching. */
function toSnakeCase(key: string): string {
  return key
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1_$2")
    .replace(/([a-z\d])([A-Z])/g, "$1_$2")
    .toLowerCase();
}

function isSensitiveKey(key: string): boolean {
  return SENSITIVE_KEYS.has(toSnakeCase(key));
}

function maskValue(value: unknown): string {
  if (typeof value === "string" && value.length >= 4) {
    const last4 = value.slice(-4);
    return `[REDACTED:****${last4}]`;
  }
  return "[REDACTED]";
}

function redactInternal(value: unknown, seen: WeakSet<object>): unknown {
  if (value === null || value === undefined) {
    return value;
  }

  if (Array.isArray(value)) {
    if (seen.has(value)) return "[CIRCULAR]";
    seen.add(value);
    const result = value.map((item) => redactInternal(item, seen));
    seen.delete(value);
    return result;
  }

  if (typeof value === "object") {
    if (seen.has(value as object)) return "[CIRCULAR]";
    seen.add(value as object);

    const result: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (isSensitiveKey(k)) {
        result[k] = maskValue(v);
      } else {
        result[k] = redactInternal(v, seen);
      }
    }

    seen.delete(value as object);
    return result;
  }

  // Primitives (string, number, boolean, bigint, symbol): return as-is.
  return value;
}

/**
 * Deep-clones `value` and masks any sensitive banking/identity fields.
 *
 * - Never mutates the input.
 * - Handles circular references safely (returns "[CIRCULAR]" for the cycle).
 * - Top-level primitives are returned unchanged (no key context to match).
 */
export function redactObject<T>(value: T): T {
  return redactInternal(value, new WeakSet()) as T;
}
