#!/usr/bin/env bash
# Bake bridge-mcp as a named mcp2cli config so you can invoke it as `mcp2cli @bridge ...`.
#
# Prerequisites:
#   - mcp2cli installed:        uv tool install mcp2cli
#   - bridge-mcp built:         npm run build  (from repo root)
#   - BRIDGE_API_KEY exported   (sandbox key recommended for first run)
#
# After this script runs, you can call any active tool as:
#   mcp2cli @bridge --list
#   mcp2cli @bridge bridge_get_customer --customer-id cust_abc
#   mcp2cli @bridge --toon bridge_list_customers --limit 5      # TOON encoding for max token savings
#
# To remove:
#   mcp2cli bake delete bridge
#
# To re-bake after rebuilding or changing env:
#   bash examples/mcp2cli-bake.sh

set -euo pipefail

if ! command -v mcp2cli >/dev/null 2>&1; then
  echo "Error: mcp2cli not found on PATH. Install with: uv tool install mcp2cli" >&2
  exit 1
fi

if [[ -z "${BRIDGE_API_KEY:-}" ]]; then
  echo "Error: BRIDGE_API_KEY env var is required." >&2
  echo "  export BRIDGE_API_KEY=<sandbox-or-prod-key>" >&2
  exit 1
fi

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DIST_ENTRY="${REPO_ROOT}/dist/index.js"

if [[ ! -f "${DIST_ENTRY}" ]]; then
  echo "Error: ${DIST_ENTRY} not found. Run \`npm run build\` first." >&2
  exit 1
fi

# Default to sandbox if BRIDGE_BASE_URL not set.
BASE_URL="${BRIDGE_BASE_URL:-https://api.sandbox.bridge.xyz/v0}"

# Replace any existing 'bridge' bake.
if mcp2cli bake list 2>/dev/null | grep -q "^bridge\b"; then
  echo "Removing existing 'bridge' bake..."
  mcp2cli bake delete bridge
fi

echo "Baking 'bridge' -> ${DIST_ENTRY}"
mcp2cli bake create bridge \
  --mcp-stdio "node ${DIST_ENTRY}" \
  --env "BRIDGE_API_KEY=${BRIDGE_API_KEY}" \
  --env "BRIDGE_BASE_URL=${BASE_URL}" \
  --env "BRIDGE_TIMEOUT_MS=${BRIDGE_TIMEOUT_MS:-30000}" \
  --env "BRIDGE_MAX_RETRIES=${BRIDGE_MAX_RETRIES:-3}"

echo
echo "Done. Quick sanity check:"
echo "  mcp2cli @bridge --list"
