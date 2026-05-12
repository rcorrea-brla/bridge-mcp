/**
 * Tests for fetchWithRetry in src/http.ts
 *
 * Uses vitest fake timers and stubbed global fetch to verify retry/backoff
 * logic without real network or real time.
 *
 * Note: `sleep` is exercised indirectly.  To keep tests fast, configs use
 * zero baseDelayMs / maxDelayMs so jitter resolves to 0ms.  The Retry-After
 * test uses a 1s value and advances fake timers to resolve the sleep.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { fetchWithRetry } from "./http.js";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeResponse(
  status: number,
  body: unknown = {},
  headers: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });
}

/**
 * Build a mock fetch that cycles through the provided response factories in
 * order. The last factory is repeated for any extra calls.
 */
function mockFetch(...factories: Array<() => Response | Promise<Response>>) {
  let callIndex = 0;
  return vi.fn(async (_url: unknown, _init: unknown) => {
    const factory = factories[Math.min(callIndex, factories.length - 1)];
    callIndex++;
    return factory();
  });
}

// Config that makes every delay essentially 0ms so tests complete instantly.
const fastConfig = {
  baseDelayMs: 0,
  maxDelayMs: 0,
  timeoutMs: 5_000,
  maxRetries: 3,
};

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("fetchWithRetry", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  // ── Happy path ────────────────────────────────────────────────────────────

  it("returns 200 on the first try without retrying", async () => {
    const mockFn = mockFetch(() => makeResponse(200, { ok: true }));
    vi.stubGlobal("fetch", mockFn);

    const response = await fetchWithRetry("https://example.com", {}, fastConfig);

    expect(response.status).toBe(200);
    expect(mockFn).toHaveBeenCalledTimes(1);
  });

  // ── Retry on 5xx ─────────────────────────────────────────────────────────

  it("retries once on 500 and returns 200 on the second attempt", async () => {
    const mockFn = mockFetch(
      () => makeResponse(500),
      () => makeResponse(200, { ok: true }),
    );
    vi.stubGlobal("fetch", mockFn);

    const response = await fetchWithRetry("https://example.com", {}, fastConfig);

    expect(response.status).toBe(200);
    expect(mockFn).toHaveBeenCalledTimes(2);
  });

  // ── 429 with Retry-After ──────────────────────────────────────────────────

  it("retries after Retry-After: 1 on 429 and succeeds", async () => {
    // Use a non-zero delay so we can assert fake-timer advancement.
    const config = { baseDelayMs: 500, maxDelayMs: 8_000, timeoutMs: 5_000, maxRetries: 3 };

    const mockFn = mockFetch(
      () => makeResponse(429, {}, { "Retry-After": "1" }),
      () => makeResponse(200),
    );
    vi.stubGlobal("fetch", mockFn);

    // Run fetchWithRetry but don't await yet — it will pause in sleep(1000).
    const promise = fetchWithRetry("https://example.com", {}, config);

    // Advance fake timers past the 1s Retry-After delay.
    await vi.runAllTimersAsync();

    const response = await promise;
    expect(response.status).toBe(200);
    expect(mockFn).toHaveBeenCalledTimes(2);
  });

  // ── No retry on 4xx ───────────────────────────────────────────────────────

  it("does not retry on 400 and returns immediately", async () => {
    const mockFn = mockFetch(() => makeResponse(400, { error: "bad request" }));
    vi.stubGlobal("fetch", mockFn);

    const response = await fetchWithRetry("https://example.com", {}, fastConfig);

    expect(response.status).toBe(400);
    expect(mockFn).toHaveBeenCalledTimes(1);
  });

  // ── Network error → retry ─────────────────────────────────────────────────

  it("retries on network error and succeeds on the next attempt", async () => {
    let call = 0;
    const mockFn = vi.fn(async () => {
      call++;
      if (call === 1) throw new TypeError("network failure");
      return makeResponse(200);
    });
    vi.stubGlobal("fetch", mockFn);

    const response = await fetchWithRetry("https://example.com", {}, fastConfig);

    expect(response.status).toBe(200);
    expect(mockFn).toHaveBeenCalledTimes(2);
  });

  // ── Timeout → retry ───────────────────────────────────────────────────────

  it("retries when a request is aborted (timeout) and succeeds on next attempt", async () => {
    let call = 0;
    const mockFn = vi.fn(async () => {
      call++;
      if (call === 1) {
        throw new DOMException("The operation was aborted.", "AbortError");
      }
      return makeResponse(200);
    });
    vi.stubGlobal("fetch", mockFn);

    const response = await fetchWithRetry("https://example.com", {}, fastConfig);

    expect(response.status).toBe(200);
    expect(mockFn).toHaveBeenCalledTimes(2);
  });

  // ── Max retries exhausted ────────────────────────────────────────────────

  it("returns last response (500) when max retries are exhausted", async () => {
    const mockFn = mockFetch(() => makeResponse(500, { error: "internal" }));
    vi.stubGlobal("fetch", mockFn);

    // maxRetries: 3 → 1 initial + 3 retries = 4 total attempts.
    const config = { ...fastConfig, maxRetries: 3 };
    const response = await fetchWithRetry("https://example.com", {}, config);

    expect(response.status).toBe(500);
    expect(mockFn).toHaveBeenCalledTimes(4);
  });
});
