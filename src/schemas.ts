/**
 * Zod runtime schemas for all 12 active read-only MCP tools.
 *
 * Each schema mirrors the JSON-schema inputSchema defined in index.ts.
 * Using .strict() everywhere so unexpected keys surface as validation errors
 * rather than silently passing through.
 */

import { z } from "zod";

// ---------------------------------------------------------------------------
// Shared field definitions
// ---------------------------------------------------------------------------

const customerId = z.string().min(1);
const cursor = z.string().min(1).optional();
const limit = z.number().int().positive().max(1000).optional();

// ---------------------------------------------------------------------------
// Per-tool schemas
// ---------------------------------------------------------------------------

export const bridgeGetCustomerSchema = z
  .object({ customer_id: customerId })
  .strict();

export const bridgeListCustomersSchema = z
  .object({ cursor, limit })
  .strict();

export const bridgeGetWalletSchema = z
  .object({ customer_id: customerId, wallet_id: z.string().min(1) })
  .strict();

export const bridgeListWalletsSchema = z
  .object({ customer_id: customerId })
  .strict();

export const bridgeGetVirtualAccountSchema = z
  .object({
    customer_id: customerId,
    virtual_account_id: z.string().min(1),
  })
  .strict();

export const bridgeListVirtualAccountsSchema = z
  .object({ customer_id: customerId })
  .strict();

export const bridgeGetTransferSchema = z
  .object({ transfer_id: z.string().min(1) })
  .strict();

export const bridgeListTransfersSchema = z
  .object({ customer_id: customerId.optional(), cursor, limit })
  .strict();

export const bridgeGetExternalAccountSchema = z
  .object({
    customer_id: customerId,
    external_account_id: z.string().min(1),
  })
  .strict();

export const bridgeListExternalAccountsSchema = z
  .object({ customer_id: customerId })
  .strict();

export const bridgeGetWebhookSchema = z
  .object({ webhook_id: z.string().min(1) })
  .strict();

export const bridgeVerifyWebhookSignatureSchema = z
  .object({
    signature_header: z.string().min(1),
    raw_body: z.string(),
    public_key: z.string().min(1),
    max_age_ms: z.number().int().positive().optional(),
  })
  .strict();

// Empty-input tools: accept an empty object (or no args at all).
// z.union allows the MCP caller to omit args entirely (undefined) or pass {}.
export const bridgeListWebhooksSchema = z.union([
  z.undefined(),
  z.object({}).strict(),
]);

export const bridgeGetExchangeRatesSchema = z.union([
  z.undefined(),
  z.object({}).strict(),
]);

// ---------------------------------------------------------------------------
// Lookup map used by handleToolCall
// ---------------------------------------------------------------------------

export const toolSchemas: Record<string, z.ZodTypeAny> = {
  bridge_get_customer: bridgeGetCustomerSchema,
  bridge_list_customers: bridgeListCustomersSchema,
  bridge_get_wallet: bridgeGetWalletSchema,
  bridge_list_wallets: bridgeListWalletsSchema,
  bridge_get_virtual_account: bridgeGetVirtualAccountSchema,
  bridge_list_virtual_accounts: bridgeListVirtualAccountsSchema,
  bridge_get_transfer: bridgeGetTransferSchema,
  bridge_list_transfers: bridgeListTransfersSchema,
  bridge_get_external_account: bridgeGetExternalAccountSchema,
  bridge_list_external_accounts: bridgeListExternalAccountsSchema,
  bridge_get_webhook: bridgeGetWebhookSchema,
  bridge_verify_webhook_signature: bridgeVerifyWebhookSignatureSchema,
  bridge_list_webhooks: bridgeListWebhooksSchema,
  bridge_get_exchange_rates: bridgeGetExchangeRatesSchema,
};
