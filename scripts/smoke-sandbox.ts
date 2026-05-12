/**
 * Smoke test script for bridge-mcp V1 read-only tools.
 *
 * Exercises all 12 Bridge-touching read endpoints against the sandbox API.
 * Uses BridgeClient directly (not through MCP transport).
 *
 * Usage:
 *   BRIDGE_API_KEY=<sandbox-key> npm run smoke
 *   # or
 *   BRIDGE_API_KEY=<sandbox-key> tsx scripts/smoke-sandbox.ts
 *
 * Exit codes:
 *   0 — all tests passed (skipped is ok)
 *   1 — one or more unexpected failures
 *   2 — environment configuration missing
 */

import { BridgeClient } from "../src/bridge-client.js";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface SmokeResult {
  step: string;
  ok: boolean;
  durationMs: number;
  error?: string;
}

interface SmokeReport {
  baseUrl: string;
  ranAt: string;
  results: SmokeResult[];
  passed: number;
  failed: number;
  skipped: number;
}

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------

const BRIDGE_API_KEY = process.env["BRIDGE_API_KEY"];
const BASE_URL =
  process.env["BRIDGE_BASE_URL"] ?? "https://api.sandbox.bridge.xyz/v0";

if (!BRIDGE_API_KEY) {
  process.stderr.write(
    [
      "Error: BRIDGE_API_KEY environment variable is required.",
      "",
      "Set it to a Bridge.xyz sandbox API key before running smoke tests:",
      "  export BRIDGE_API_KEY=<your-sandbox-key>",
      "  npm run smoke",
      "",
    ].join("\n"),
  );
  process.exit(2);
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const client = new BridgeClient({ apiKey: BRIDGE_API_KEY, baseUrl: BASE_URL });
const results: SmokeResult[] = [];

async function run<T>(
  step: string,
  fn: () => Promise<T>,
): Promise<{ ok: boolean; value: T | undefined }> {
  const start = Date.now();
  try {
    const value = await fn();
    const durationMs = Date.now() - start;
    results.push({ step, ok: true, durationMs });
    return { ok: true, value };
  } catch (err) {
    const durationMs = Date.now() - start;
    const error =
      err instanceof Error ? err.message : String(err);
    results.push({ step, ok: false, durationMs, error });
    return { ok: false, value: undefined };
  }
}

function skip(step: string, reason: string): void {
  results.push({ step, ok: false, durationMs: 0, error: reason });
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main(): Promise<void> {
  // 1. listCustomers
  const listCustomersResult = await run("listCustomers", () =>
    client.listCustomers(undefined, 5),
  );

  const firstCustomerId =
    listCustomersResult.ok &&
    listCustomersResult.value?.data &&
    listCustomersResult.value.data.length > 0
      ? listCustomersResult.value.data[0]!.id
      : undefined;

  // 2. getCustomer (depends on #1)
  if (firstCustomerId) {
    await run("getCustomer", () => client.getCustomer(firstCustomerId));
  } else {
    skip("getCustomer", "no_customer_in_sandbox");
  }

  // 3. listWallets (depends on #1)
  let firstWalletId: string | undefined;
  if (firstCustomerId) {
    const listWalletsResult = await run("listWallets", () =>
      client.listWallets(firstCustomerId),
    );
    firstWalletId =
      listWalletsResult.ok &&
      listWalletsResult.value?.data &&
      listWalletsResult.value.data.length > 0
        ? listWalletsResult.value.data[0]!.id
        : undefined;
  } else {
    skip("listWallets", "no_customer_in_sandbox");
  }

  // 4. getWallet (depends on #3)
  if (firstCustomerId && firstWalletId) {
    await run("getWallet", () =>
      client.getWallet(firstCustomerId, firstWalletId!),
    );
  } else {
    skip("getWallet", firstCustomerId ? "no_wallet_in_sandbox" : "no_customer_in_sandbox");
  }

  // 5. listVirtualAccounts (depends on #1)
  let firstVirtualAccountId: string | undefined;
  if (firstCustomerId) {
    const listVAResult = await run("listVirtualAccounts", () =>
      client.listVirtualAccounts(firstCustomerId),
    );
    firstVirtualAccountId =
      listVAResult.ok &&
      listVAResult.value?.data &&
      listVAResult.value.data.length > 0
        ? listVAResult.value.data[0]!.id
        : undefined;
  } else {
    skip("listVirtualAccounts", "no_customer_in_sandbox");
  }

  // 6. getVirtualAccount (depends on #5)
  if (firstCustomerId && firstVirtualAccountId) {
    await run("getVirtualAccount", () =>
      client.getVirtualAccount(firstCustomerId, firstVirtualAccountId!),
    );
  } else {
    skip(
      "getVirtualAccount",
      firstCustomerId
        ? "no_virtual_account_in_sandbox"
        : "no_customer_in_sandbox",
    );
  }

  // 7. listExternalAccounts (depends on #1)
  let firstExternalAccountId: string | undefined;
  if (firstCustomerId) {
    const listEAResult = await run("listExternalAccounts", () =>
      client.listExternalAccounts(firstCustomerId),
    );
    firstExternalAccountId =
      listEAResult.ok &&
      listEAResult.value?.data &&
      listEAResult.value.data.length > 0
        ? listEAResult.value.data[0]!.id
        : undefined;
  } else {
    skip("listExternalAccounts", "no_customer_in_sandbox");
  }

  // 8. getExternalAccount (depends on #7)
  if (firstCustomerId && firstExternalAccountId) {
    await run("getExternalAccount", () =>
      client.getExternalAccount(firstCustomerId, firstExternalAccountId!),
    );
  } else {
    skip(
      "getExternalAccount",
      firstCustomerId
        ? "no_external_account_in_sandbox"
        : "no_customer_in_sandbox",
    );
  }

  // 9. listTransfers
  const listTransfersResult = await run("listTransfers", () =>
    client.listTransfers(undefined, undefined, 5),
  );
  const firstTransferId =
    listTransfersResult.ok &&
    listTransfersResult.value?.data &&
    listTransfersResult.value.data.length > 0
      ? listTransfersResult.value.data[0]!.id
      : undefined;

  // 10. getTransfer (depends on #9)
  if (firstTransferId) {
    await run("getTransfer", () => client.getTransfer(firstTransferId));
  } else {
    skip("getTransfer", "no_transfer_in_sandbox");
  }

  // 11. listWebhooks
  const listWebhooksResult = await run("listWebhooks", () =>
    client.listWebhooks(),
  );
  const firstWebhookId =
    listWebhooksResult.ok &&
    listWebhooksResult.value?.data &&
    listWebhooksResult.value.data.length > 0
      ? listWebhooksResult.value.data[0]!.id
      : undefined;

  // 12. getWebhook (depends on #11)
  if (firstWebhookId) {
    await run("getWebhook", () => client.getWebhook(firstWebhookId));
  } else {
    skip("getWebhook", "no_webhook_in_sandbox");
  }

  // 13. getExchangeRates (always runs)
  await run("getExchangeRates", () => client.getExchangeRates());

  // ---------------------------------------------------------------------------
  // Report
  // ---------------------------------------------------------------------------

  // Classify results: ok=true → passed; ok=false with dependency-skip errors → skipped;
  // ok=false with real error → failed.
  const SKIP_REASONS = new Set([
    "no_customer_in_sandbox",
    "no_wallet_in_sandbox",
    "no_virtual_account_in_sandbox",
    "no_external_account_in_sandbox",
    "no_transfer_in_sandbox",
    "no_webhook_in_sandbox",
  ]);

  const passed = results.filter((r) => r.ok).length;
  const skipped = results.filter(
    (r) => !r.ok && r.error && SKIP_REASONS.has(r.error),
  ).length;
  const failed = results.filter(
    (r) => !r.ok && (!r.error || !SKIP_REASONS.has(r.error)),
  ).length;

  const report: SmokeReport = {
    baseUrl: BASE_URL,
    ranAt: new Date().toISOString(),
    results,
    passed,
    failed,
    skipped,
  };

  process.stdout.write(JSON.stringify(report, null, 2) + "\n");

  if (failed > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  process.stderr.write(`Fatal error: ${err instanceof Error ? err.message : String(err)}\n`);
  process.exit(1);
});
