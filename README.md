# Bridge MCP Server

A Model Context Protocol (MCP) server wrapping the [Bridge.xyz](https://bridge.xyz) stablecoin
infrastructure API. V1 is read-only with security hardening.

---

## IMPORTANT — Scope Notice

**V1 exposes only read endpoints.** All write and money-movement tools
(`bridge_create_customer`, `bridge_create_wallet`, `bridge_create_virtual_account`,
`bridge_create_transfer`, `bridge_create_external_account`, `bridge_create_webhook`)
and webhook lifecycle methods (`enableWebhook`, `disableWebhook`, `deleteWebhook`)
are disabled until V2.

This scope decision is intentional: write tools require additional hardening
(Idempotency-Key wiring, ToS/KYC field expansion, deeper PII redaction review)
before they are safe to expose over MCP.

Reference: `~/Projects/TDDs/features/2026-05-11-bridge-mcp-hardening.md`

---

## Features

- 12 read-only Bridge API tools covering customers, wallets, virtual accounts,
  external accounts, transfers, webhooks, and exchange rates.
- 2 helper tools: `bridge_get_webhook` (read by ID) and
  `bridge_verify_webhook_signature` (local RSA-SHA256 verification, no network call).
- HTTP resilience: per-request timeout via `AbortController`, exponential backoff
  with full jitter, `Retry-After`-aware retry on 429/5xx responses.
- PII redaction: sensitive banking and identity fields are masked in all error
  responses and logs before they leave the process.
- Zod runtime input validation for all 14 active tools — malformed input returns
  a structured JSON error instead of crashing the MCP request.
- Webhook signature verification helper implementing the Bridge.xyz RSA-SHA256/PKCS1v15
  spec with 10-minute replay protection.

---

## Installation

Clone and build from source:

```bash
git clone https://github.com/lnflash/bridge-mcp.git
cd bridge-mcp
npm install
npm run build
```

---

## Configuration

| Variable | Default | Description |
|---|---|---|
| `BRIDGE_API_KEY` | required | Bridge.xyz API key (production or sandbox) |
| `BRIDGE_BASE_URL` | `https://api.bridge.xyz/v0` | Base URL override (e.g., use the sandbox URL during development) |
| `BRIDGE_TIMEOUT_MS` | `30000` | Per-request timeout in milliseconds |
| `BRIDGE_MAX_RETRIES` | `3` | Maximum retry attempts on 429 or 5xx responses |

---

## Usage with Claude Desktop

Add to your Claude Desktop configuration
(`~/Library/Application Support/Claude/claude_desktop_config.json` on macOS):

```json
{
  "mcpServers": {
    "bridge": {
      "command": "node",
      "args": ["/path/to/bridge-mcp/dist/index.js"],
      "env": {
        "BRIDGE_API_KEY": "your-api-key-here"
      }
    }
  }
}
```

For sandbox testing, add `"BRIDGE_BASE_URL": "https://api.sandbox.bridge.xyz/v0"` to the
`env` block.

---

## Using via mcp2cli (token-efficient CLI)

[mcp2cli](https://github.com/knowsuchagency/mcp2cli) is a runtime adapter that turns any
MCP stdio server into a CLI. For LLM clients with large tool catalogs, this avoids
loading every tool schema into every turn — schemas are fetched on demand only when a
tool is inspected or called. Tradeoff: each call spawns a fresh `node` process
(stdio cold-start), so it is better suited to ad-hoc invocations than tight loops.

### Install

```bash
uv tool install mcp2cli            # requires uv: https://docs.astral.sh/uv/
npm run build                      # build bridge-mcp first
```

### Bake the server

The repo ships an idempotent setup script:

```bash
export BRIDGE_API_KEY=<sandbox-key>
export BRIDGE_BASE_URL=https://api.sandbox.bridge.xyz/v0   # optional
bash examples/mcp2cli-bake.sh
```

This stores a named config (`bridge`) at `~/.config/mcp2cli/baked.json` pointing at
`dist/index.js` with your env vars baked in.

### Use

```bash
mcp2cli @bridge --list                                            # list active tools
mcp2cli @bridge bridge_get_customer --help                        # inspect schema
mcp2cli @bridge bridge_get_customer --customer-id cust_abc        # call
mcp2cli @bridge bridge_list_customers --limit 5                   # paginate
mcp2cli @bridge --toon bridge_list_transfers --limit 10           # TOON encoding (extra compression)
mcp2cli @bridge bridge_get_exchange_rates | jq '.usd.brl'         # pipe to jq
```

`mcp2cli` translates snake_case MCP arg names into `--kebab-case` flags
(`customer_id` → `--customer-id`). Output is compact JSON when piped, pretty
when TTY-attached (or pass `--pretty`).

### CLI smoke test

A bash equivalent of `scripts/smoke-sandbox.ts` that exercises the 12 read tools
through the `mcp2cli` adapter:

```bash
bash scripts/smoke-sandbox-mcp2cli.sh
```

Requires `jq` and the `bridge` bake to exist. Exits 0 on success, 1 on unexpected
failures, 2 on missing prerequisites. Useful when validating the MCP transport
path (not just the `BridgeClient` direct path).

---

## Available Tools

### Active (14)

| Tool | Description |
|---|---|
| `bridge_get_customer` | Get a customer by ID |
| `bridge_list_customers` | List customers with optional pagination |
| `bridge_get_wallet` | Get a wallet by customer ID and wallet ID |
| `bridge_list_wallets` | List all wallets for a customer |
| `bridge_get_virtual_account` | Get a virtual account by customer ID and virtual account ID |
| `bridge_list_virtual_accounts` | List all virtual accounts for a customer |
| `bridge_get_external_account` | Get an external bank account by customer ID and external account ID |
| `bridge_list_external_accounts` | List all external accounts for a customer |
| `bridge_get_transfer` | Get a transfer by ID |
| `bridge_list_transfers` | List transfers with optional filtering by customer |
| `bridge_get_webhook` | Get a webhook subscription by ID (includes the PEM public key for signature verification) |
| `bridge_verify_webhook_signature` | Verify a Bridge.xyz webhook event signature locally — no network call |
| `bridge_list_webhooks` | List all webhook endpoints |
| `bridge_get_exchange_rates` | Get current exchange rates between currencies |

### Disabled in V1 (9)

These tools are compiled-in but commented out at both the MCP layer and the
`BridgeClient` layer. They will be enabled in V2 once the prerequisites listed
below are complete. See the TDD for the full scope.

| Tool | Reason disabled |
|---|---|
| `bridge_create_customer` | Write op; ToS acceptance and KYC field expansion pending |
| `bridge_create_wallet` | Write op; depends on customer create being stable |
| `bridge_create_virtual_account` | Write op; fiat-to-stablecoin routing requires review |
| `bridge_create_transfer` | Money movement; awaits Idempotency-Key wiring in V2 |
| `bridge_create_external_account` | Write op; links payout bank account |
| `bridge_create_webhook` | Write op; creates event subscription endpoint |
| `enableWebhook` (client method) | State-altering write op; deferred to V2 |
| `disableWebhook` (client method) | State-altering write op; deferred to V2 |
| `deleteWebhook` (client method) | State-altering write op; deferred to V2 |

---

## Resilience and Security

### Timeout and Retry Policy

Every outbound HTTP call goes through `fetchWithRetry` (`src/http.ts`):

- **Timeout**: each attempt is wrapped in an `AbortController` with a deadline
  of `BRIDGE_TIMEOUT_MS` ms (default 30 s). A timed-out request is treated as a
  transient failure and retried.
- **Retryable statuses**: 429, 500, 502, 503, 504.
- **Backoff**: exponential backoff with full jitter:
  `delay = random(0, min(maxDelayMs, baseDelayMs * 2^attempt))`.
  Base delay is 500 ms; cap is 8 000 ms.
- **Retry-After**: when the Bridge API returns a `429` with a `Retry-After`
  header (integer seconds or HTTP-date), the client waits exactly that long
  (capped at `maxDelayMs`) before retrying.
- **Max retries**: controlled by `BRIDGE_MAX_RETRIES` (default 3 retries after
  the initial attempt, i.e., up to 4 total attempts).

### PII Redaction

`redactObject` (`src/redact.ts`) deep-clones any value before it appears in an
error response or log entry, masking the following field names
(matched case-insensitively, camelCase normalised to snake_case):

`account_number`, `routing_number`, `iban`, `bic`, `swift`,
`tax_identification_number`, `ein`, `ssn`, `bank_account_number`,
`full_account_number`, `birth_date`, `date_of_birth`

Masked values use the pattern `[REDACTED:****1234]` when the original value is
a string of 4 or more characters (last 4 chars preserved for traceability).
Shorter strings and non-strings become `[REDACTED]`.

`BridgeApiError` applies redaction at construction time so the API response body
is never stored unmasked anywhere in the process.

### Webhook Signature Verification

`bridge_verify_webhook_signature` calls `verifyWebhookSignature`
(`src/webhook-verify.ts`) locally without making any network request.

Bridge signs each webhook event with RSA-SHA256/PKCS1v15. The signed string is
`${timestampMs}.${rawBody}`. The signature and timestamp are delivered in the
`X-Webhook-Signature` header as `t=<timestamp_ms>,v0=<base64_signature>`.

Example consumer code (TypeScript):

```typescript
import { verifyWebhookSignature } from "bridge-mcp/src/webhook-verify.js";

// webhook is in the Webhook interface from bridge-client.ts
const result = verifyWebhookSignature({
  signatureHeader: req.headers["x-webhook-signature"] as string,
  rawBody: rawBodyString,        // string, not parsed JSON
  publicKey: webhook.public_key, // PEM from GET /webhooks/{id}
  maxAgeMs: 600_000,             // 10-minute replay window (default)
});

if (!result.valid) {
  console.error("Rejected webhook:", result.reason);
  res.status(401).end();
  return;
}
// result.timestampMs is the verified event timestamp
```

The helper returns `{ valid: false, reason }` for the following conditions:
`missing_header`, `malformed_header`, `invalid_timestamp`, `expired` (outside
replay window), `invalid_signature`, `verification_error`.

---

## Smoke Test

The smoke test exercises all 12 Bridge-touching read tools sequentially against
the sandbox API and prints a structured JSON report.

```bash
export BRIDGE_API_KEY=<your-sandbox-key>
npm run smoke
```

The script exits with:
- `0` if all tests pass (skipped is acceptable — e.g., an empty sandbox has no customers).
- `1` if any tool returns an unexpected error (HTTP failure, timeout, etc.).
- `2` if `BRIDGE_API_KEY` is not set.

Steps exercised (in order): `listCustomers`, `getCustomer`, `listWallets`,
`getWallet`, `listVirtualAccounts`, `getVirtualAccount`, `listExternalAccounts`,
`getExternalAccount`, `listTransfers`, `getTransfer`, `listWebhooks`,
`getWebhook`, `getExchangeRates`.

Customer-scoped reads are skipped (not failed) when the sandbox has no customers.
The same applies to transfers and webhooks.

---

## Development

```bash
# TypeScript watch mode
npm run dev

# Compile
npm run build

# Type check (no emit)
npm run typecheck

# Lint
npm run lint

# Format source files
npm run format

# Run Vitest test suite
npm run test
```

---

## V2 Roadmap

- Reactivate create tools with Idempotency-Key support to prevent duplicate
  resource creation on retry.
- Expand `bridge_create_customer` with ToS acceptance and KYC field wiring.
- Expand `bridge_create_transfer` with `wire_message` and features flags
  (`flexible_amount`, `static_template`, `allow_any_from_address`).
- Reactivate webhook lifecycle tools: enable, disable, delete.
- Add coverage for Bridge endpoints not yet wrapped (e.g., KYC links,
  developer fee reports).

---

## License

MIT

---

## Links

- [Bridge.xyz](https://bridge.xyz)
- [Bridge API Docs](https://apidocs.bridge.xyz)
- [MCP Protocol](https://modelcontextprotocol.io)
