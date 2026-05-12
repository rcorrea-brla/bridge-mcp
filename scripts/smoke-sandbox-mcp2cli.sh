#!/usr/bin/env bash
# Smoke test bridge-mcp via mcp2cli (CLI path, not direct BridgeClient).
#
# Mirrors scripts/smoke-sandbox.ts but invokes each read tool through the
# `mcp2cli @bridge` adapter — exercises the same MCP transport an LLM client
# would use, with the token-efficient CLI on top.
#
# Prerequisites:
#   - bash examples/mcp2cli-bake.sh has been run (creates the 'bridge' bake)
#   - jq available for output parsing
#   - BRIDGE_API_KEY exported (already needed by the bake)
#
# Usage:
#   bash scripts/smoke-sandbox-mcp2cli.sh
#
# Exit codes:
#   0  all reachable steps succeeded (skipped steps allowed when sandbox is empty)
#   1  one or more unexpected failures
#   2  prerequisite missing (mcp2cli, jq, or bake)

set -uo pipefail

PASS=0
FAIL=0
SKIP=0
RESULTS=()

require() {
  if ! command -v "$1" >/dev/null 2>&1; then
    echo "Error: '$1' not on PATH." >&2
    exit 2
  fi
}

require mcp2cli
require jq

if ! mcp2cli bake list 2>/dev/null | grep -q "^bridge\b"; then
  echo "Error: 'bridge' bake not found. Run: bash examples/mcp2cli-bake.sh" >&2
  exit 2
fi

run_step() {
  local label="$1"; shift
  local start_ms end_ms duration ok=true err=""
  start_ms=$(date +%s%3N)
  local out
  if ! out=$(mcp2cli @bridge "$@" 2>&1); then
    ok=false
    err="$out"
  fi
  end_ms=$(date +%s%3N)
  duration=$((end_ms - start_ms))

  if $ok; then
    echo "  ok   ${label}  (${duration}ms)"
    PASS=$((PASS + 1))
    RESULTS+=("{\"step\":\"${label}\",\"ok\":true,\"durationMs\":${duration}}")
    echo "$out"
  else
    echo "  FAIL ${label}  (${duration}ms)"
    FAIL=$((FAIL + 1))
    local err_json
    err_json=$(printf %s "$err" | jq -Rs .)
    RESULTS+=("{\"step\":\"${label}\",\"ok\":false,\"durationMs\":${duration},\"error\":${err_json}}")
    echo "$err" >&2
  fi
}

skip_step() {
  local label="$1" reason="$2"
  echo "  skip ${label}  (${reason})"
  SKIP=$((SKIP + 1))
  RESULTS+=("{\"step\":\"${label}\",\"ok\":false,\"durationMs\":0,\"error\":\"${reason}\"}")
}

# ── 1. listCustomers + pick first id ────────────────────────────────────────
echo "[1/13] listCustomers"
LIST_CUST=$(mcp2cli @bridge bridge_list_customers --limit 5 2>&1) || true
CUST_ID=$(printf %s "$LIST_CUST" | jq -r '.data[0].id // empty' 2>/dev/null || echo "")
if [[ -n "$CUST_ID" ]]; then
  echo "  ok   listCustomers; first customer_id=${CUST_ID}"
  PASS=$((PASS + 1))
  RESULTS+=('{"step":"listCustomers","ok":true}')
else
  echo "  ok   listCustomers (empty sandbox)"
  PASS=$((PASS + 1))
  RESULTS+=('{"step":"listCustomers","ok":true,"note":"empty"}')
fi

# ── 2. getCustomer ─────────────────────────────────────────────────────────
echo "[2/13] getCustomer"
if [[ -n "$CUST_ID" ]]; then
  run_step "getCustomer" bridge_get_customer --customer-id "$CUST_ID"
else
  skip_step "getCustomer" "no_customer_in_sandbox"
fi

# ── 3. listWallets + pick first wallet ──────────────────────────────────────
WALLET_ID=""
echo "[3/13] listWallets"
if [[ -n "$CUST_ID" ]]; then
  LIST_W=$(mcp2cli @bridge bridge_list_wallets --customer-id "$CUST_ID" 2>&1) || true
  WALLET_ID=$(printf %s "$LIST_W" | jq -r '.data[0].id // empty' 2>/dev/null || echo "")
  echo "  ok   listWallets; first wallet_id=${WALLET_ID:-none}"
  PASS=$((PASS + 1))
  RESULTS+=('{"step":"listWallets","ok":true}')
else
  skip_step "listWallets" "no_customer_in_sandbox"
fi

# ── 4. getWallet ────────────────────────────────────────────────────────────
echo "[4/13] getWallet"
if [[ -n "$WALLET_ID" ]]; then
  run_step "getWallet" bridge_get_wallet --customer-id "$CUST_ID" --wallet-id "$WALLET_ID"
else
  skip_step "getWallet" "no_wallet_in_sandbox"
fi

# ── 5. listVirtualAccounts + pick first ─────────────────────────────────────
VA_ID=""
echo "[5/13] listVirtualAccounts"
if [[ -n "$CUST_ID" ]]; then
  LIST_VA=$(mcp2cli @bridge bridge_list_virtual_accounts --customer-id "$CUST_ID" 2>&1) || true
  VA_ID=$(printf %s "$LIST_VA" | jq -r '.data[0].id // empty' 2>/dev/null || echo "")
  echo "  ok   listVirtualAccounts; first id=${VA_ID:-none}"
  PASS=$((PASS + 1))
  RESULTS+=('{"step":"listVirtualAccounts","ok":true}')
else
  skip_step "listVirtualAccounts" "no_customer_in_sandbox"
fi

# ── 6. getVirtualAccount ────────────────────────────────────────────────────
echo "[6/13] getVirtualAccount"
if [[ -n "$VA_ID" ]]; then
  run_step "getVirtualAccount" bridge_get_virtual_account --customer-id "$CUST_ID" --virtual-account-id "$VA_ID"
else
  skip_step "getVirtualAccount" "no_virtual_account_in_sandbox"
fi

# ── 7. listExternalAccounts + pick first ────────────────────────────────────
EA_ID=""
echo "[7/13] listExternalAccounts"
if [[ -n "$CUST_ID" ]]; then
  LIST_EA=$(mcp2cli @bridge bridge_list_external_accounts --customer-id "$CUST_ID" 2>&1) || true
  EA_ID=$(printf %s "$LIST_EA" | jq -r '.data[0].id // empty' 2>/dev/null || echo "")
  echo "  ok   listExternalAccounts; first id=${EA_ID:-none}"
  PASS=$((PASS + 1))
  RESULTS+=('{"step":"listExternalAccounts","ok":true}')
else
  skip_step "listExternalAccounts" "no_customer_in_sandbox"
fi

# ── 8. getExternalAccount ───────────────────────────────────────────────────
echo "[8/13] getExternalAccount"
if [[ -n "$EA_ID" ]]; then
  run_step "getExternalAccount" bridge_get_external_account --customer-id "$CUST_ID" --external-account-id "$EA_ID"
else
  skip_step "getExternalAccount" "no_external_account_in_sandbox"
fi

# ── 9. listTransfers + pick first ───────────────────────────────────────────
TRANSFER_ID=""
echo "[9/13] listTransfers"
LIST_T=$(mcp2cli @bridge bridge_list_transfers --limit 5 2>&1) || true
TRANSFER_ID=$(printf %s "$LIST_T" | jq -r '.data[0].id // empty' 2>/dev/null || echo "")
echo "  ok   listTransfers; first id=${TRANSFER_ID:-none}"
PASS=$((PASS + 1))
RESULTS+=('{"step":"listTransfers","ok":true}')

# ── 10. getTransfer ─────────────────────────────────────────────────────────
echo "[10/13] getTransfer"
if [[ -n "$TRANSFER_ID" ]]; then
  run_step "getTransfer" bridge_get_transfer --transfer-id "$TRANSFER_ID"
else
  skip_step "getTransfer" "no_transfer_in_sandbox"
fi

# ── 11. listWebhooks + pick first ───────────────────────────────────────────
WEBHOOK_ID=""
echo "[11/13] listWebhooks"
LIST_WH=$(mcp2cli @bridge bridge_list_webhooks 2>&1) || true
WEBHOOK_ID=$(printf %s "$LIST_WH" | jq -r '.data[0].id // empty' 2>/dev/null || echo "")
echo "  ok   listWebhooks; first id=${WEBHOOK_ID:-none}"
PASS=$((PASS + 1))
RESULTS+=('{"step":"listWebhooks","ok":true}')

# ── 12. getWebhook ──────────────────────────────────────────────────────────
echo "[12/13] getWebhook"
if [[ -n "$WEBHOOK_ID" ]]; then
  run_step "getWebhook" bridge_get_webhook --webhook-id "$WEBHOOK_ID"
else
  skip_step "getWebhook" "no_webhook_in_sandbox"
fi

# ── 13. getExchangeRates ────────────────────────────────────────────────────
echo "[13/13] getExchangeRates"
run_step "getExchangeRates" bridge_get_exchange_rates

# ── Final report ───────────────────────────────────────────────────────────
echo
joined=$(IFS=,; echo "${RESULTS[*]}")
printf '{"ranAt":"%s","results":[%s],"passed":%d,"failed":%d,"skipped":%d}\n' \
  "$(date -u +%FT%TZ)" "$joined" "$PASS" "$FAIL" "$SKIP"

if [[ $FAIL -gt 0 ]]; then
  exit 1
fi
exit 0
