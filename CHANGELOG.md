# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.2.0] - 2026-05-12

### Added
- HTTP resilience layer (`src/http.ts`) with timeout (`AbortController`),
  exponential backoff + full jitter retries on 429/5xx, and `Retry-After`
  support. Configurable via `BRIDGE_TIMEOUT_MS` and `BRIDGE_MAX_RETRIES`.
- PII redaction (`src/redact.ts`): banking and identity fields masked in
  errors and logs (last 4 chars preserved when length >= 4).
- Zod runtime input validation for all active MCP tools — malformed input
  returns a structured JSON error instead of crashing.
- New tool `bridge_get_webhook` (read by ID).
- New tool `bridge_verify_webhook_signature` — local helper implementing
  Bridge.xyz signature spec (RSA-SHA256/PKCS1v15 over `${t}.${body}`,
  10-min replay window).
- Vitest test suite (108 tests).
- GitHub Actions CI: typecheck, lint, format check, audit, tests.
- ESLint + Prettier configuration.
- Smoke test script (`npm run smoke`) exercising all 12 read endpoints.

### Changed
- `BridgeApiError.response` is now redacted at construction time.
- `handleToolCall` catch returns structured JSON for unknown errors instead
  of throwing (fixes a silent failure that broke MCP requests).
- `BridgeClient.request` now uses `fetchWithRetry`.

### Disabled (deferred to V2)
- All create/POST tools (`bridge_create_customer`, `bridge_create_wallet`,
  `bridge_create_virtual_account`, `bridge_create_transfer`,
  `bridge_create_external_account`, `bridge_create_webhook`) — commented
  out at MCP and client layer pending Idempotency-Key and ToS/KYC field
  wiring.
- Webhook lifecycle methods (`enableWebhook`, `disableWebhook`,
  `deleteWebhook`) — write ops, deferred to V2.

### Notes
- Tracked in TDD `~/Projects/TDDs/features/2026-05-11-bridge-mcp-hardening.md`.

## [0.1.0]

### Added
- Initial fork of `@lnflash/bridge-mcp`.
