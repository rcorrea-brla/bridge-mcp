/**
 * Resilient HTTP layer with timeout, retry, and exponential backoff.
 */

export interface RetryConfig {
  /** Timeout per attempt in ms. Default: BRIDGE_TIMEOUT_MS env or 30_000 */
  timeoutMs?: number;
  /** Max number of retries after initial attempt. Default: BRIDGE_MAX_RETRIES env or 3 */
  maxRetries?: number;
  /** Base delay for exponential backoff in ms. Default: 500 */
  baseDelayMs?: number;
  /** Max delay cap in ms. Default: 8_000 */
  maxDelayMs?: number;
}

// Read env-var defaults once at module load time.
const ENV_TIMEOUT_MS = parseInt(process.env["BRIDGE_TIMEOUT_MS"] ?? "", 10);
const ENV_MAX_RETRIES = parseInt(process.env["BRIDGE_MAX_RETRIES"] ?? "", 10);

const DEFAULT_TIMEOUT_MS = Number.isFinite(ENV_TIMEOUT_MS) ? ENV_TIMEOUT_MS : 30_000;
const DEFAULT_MAX_RETRIES = Number.isFinite(ENV_MAX_RETRIES) ? ENV_MAX_RETRIES : 3;
const DEFAULT_BASE_DELAY_MS = 500;
const DEFAULT_MAX_DELAY_MS = 8_000;

/** Statuses that are safe to retry. */
const RETRYABLE_STATUSES = new Set([429, 500, 502, 503, 504]);

/**
 * Sleep for `ms` milliseconds.  Exposed as a named export so tests can stub it.
 */
export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Parse a `Retry-After` header value into milliseconds.
 * Accepts integer seconds or an HTTP-date string.
 * Returns `null` if parsing fails.
 */
function parseRetryAfterMs(value: string | null): number | null {
  if (!value) return null;

  const seconds = parseInt(value, 10);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return seconds * 1000;
  }

  // Try HTTP-date format (e.g. "Wed, 21 Oct 2015 07:28:00 GMT")
  const date = new Date(value);
  if (!isNaN(date.getTime())) {
    const delay = date.getTime() - Date.now();
    return delay > 0 ? delay : 0;
  }

  return null;
}

/**
 * Compute exponential backoff with full jitter.
 * delay = random(0, min(maxDelayMs, baseDelayMs * 2^attempt))
 */
function jitteredDelay(attempt: number, baseDelayMs: number, maxDelayMs: number): number {
  const cap = Math.min(maxDelayMs, baseDelayMs * Math.pow(2, attempt));
  return Math.random() * cap;
}

/**
 * Fetch `url` with per-attempt timeout, retry on transient errors, and
 * Retry-After-aware backoff for 429 responses.
 *
 * On final failure the last response (or thrown network error converted to a
 * synthetic Response) is returned — the caller decides how to handle it.
 */
export async function fetchWithRetry(
  url: string,
  init: RequestInit,
  config?: RetryConfig,
): Promise<Response> {
  const timeoutMs = config?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxRetries = config?.maxRetries ?? DEFAULT_MAX_RETRIES;
  const baseDelayMs = config?.baseDelayMs ?? DEFAULT_BASE_DELAY_MS;
  const maxDelayMs = config?.maxDelayMs ?? DEFAULT_MAX_DELAY_MS;

  let lastResponse: Response | null = null;
  const totalAttempts = 1 + maxRetries; // initial + retries

  for (let attempt = 0; attempt < totalAttempts; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    let response: Response;
    let networkError = false;

    try {
      response = await fetch(url, { ...init, signal: controller.signal });
    } catch (err) {
      networkError = true;
      // Last attempt: synthesize a 503 response so the caller gets a Response object.
      if (attempt === totalAttempts - 1) {
        clearTimeout(timer);
        // Return a synthetic response representing the network failure.
        return new Response(JSON.stringify({ error: String(err) }), {
          status: 503,
          headers: { "Content-Type": "application/json" },
        });
      }
      // Not the last attempt — fall through to delay and retry.
      clearTimeout(timer);
      const delayMs = jitteredDelay(attempt, baseDelayMs, maxDelayMs);
      await sleep(delayMs);
      continue;
    } finally {
      clearTimeout(timer);
    }

    lastResponse = response;

    // Non-retryable: 2xx, 3xx, or 4xx (except 429).
    if (!RETRYABLE_STATUSES.has(response.status)) {
      return response;
    }

    // Retryable status — if this is the last attempt, return as-is.
    if (attempt === totalAttempts - 1) {
      return response;
    }

    // Compute delay before next attempt.
    let delayMs: number;
    if (response.status === 429) {
      const retryAfterMs = parseRetryAfterMs(response.headers.get("Retry-After"));
      if (retryAfterMs !== null) {
        delayMs = Math.min(retryAfterMs, maxDelayMs);
      } else {
        delayMs = jitteredDelay(attempt, baseDelayMs, maxDelayMs);
      }
    } else {
      delayMs = jitteredDelay(attempt, baseDelayMs, maxDelayMs);
    }

    await sleep(delayMs);
  }

  // Should never reach here, but satisfy TypeScript.
  return lastResponse!;
}
