#!/usr/bin/env node

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  Tool,
} from "@modelcontextprotocol/sdk/types.js";
import {
  BridgeClient,
  BridgeApiError,
  CreateCustomerRequest,
  CreateWalletRequest,
  CreateVirtualAccountRequest,
  CreateTransferRequest,
  CreateExternalAccountRequest,
  CreateWebhookRequest,
} from "./bridge-client.js";
import { redactObject } from "./redact.js";
import { toolSchemas } from "./schemas.js";
import { verifyWebhookSignature } from "./webhook-verify.js";

const API_KEY = process.env.BRIDGE_API_KEY;
const BASE_URL = process.env.BRIDGE_BASE_URL;

if (!API_KEY) {
  console.error("Error: BRIDGE_API_KEY environment variable is required");
  process.exit(1);
}

const client = new BridgeClient({
  apiKey: API_KEY,
  baseUrl: BASE_URL,
});

// Scope V1 (2026-05-11): only read/query tools exposed.
// Write & money-movement tools below kept commented until hardening complete
// (idempotency, ToS/KYC fields, redaction, retry — see TDD 2026-05-11-bridge-mcp-hardening.md).
const tools: Tool[] = [
  /* DISABLED — write tool, exposes customer creation
  {
    name: "bridge_create_customer",
    description:
      "Create a new customer (individual or business) for KYC/KYB onboarding",
    inputSchema: {
      type: "object",
      properties: {
        type: {
          type: "string",
          enum: ["individual", "business"],
          description: "Customer type",
        },
        first_name: {
          type: "string",
          description: "First name (required for individual)",
        },
        last_name: {
          type: "string",
          description: "Last name (required for individual)",
        },
        business_name: {
          type: "string",
          description: "Business name (required for business)",
        },
        email: {
          type: "string",
          description: "Email address",
        },
        phone: {
          type: "string",
          description: "Phone number",
        },
        street_line_1: { type: "string" },
        city: { type: "string" },
        state: { type: "string" },
        postal_code: { type: "string" },
        country: { type: "string" },
      },
      required: ["type", "email"],
    },
  },
  */
  {
    name: "bridge_get_customer",
    description: "Get a customer by ID",
    inputSchema: {
      type: "object",
      properties: {
        customer_id: {
          type: "string",
          description: "The customer ID",
        },
      },
      required: ["customer_id"],
    },
  },
  {
    name: "bridge_list_customers",
    description: "List all customers with optional pagination",
    inputSchema: {
      type: "object",
      properties: {
        cursor: {
          type: "string",
          description: "Pagination cursor",
        },
        limit: {
          type: "number",
          description: "Maximum number of results",
        },
      },
    },
  },
  /* DISABLED — write tool, creates custodial wallet
  {
    name: "bridge_create_wallet",
    description:
      "Create a custodial wallet for a customer on a specific blockchain",
    inputSchema: {
      type: "object",
      properties: {
        customer_id: {
          type: "string",
          description: "The customer ID",
        },
        chain: {
          type: "string",
          enum: ["solana", "ethereum", "polygon", "base"],
          description: "The blockchain to create the wallet on",
        },
      },
      required: ["customer_id", "chain"],
    },
  },
  */
  {
    name: "bridge_get_wallet",
    description: "Get a wallet by ID",
    inputSchema: {
      type: "object",
      properties: {
        customer_id: {
          type: "string",
          description: "The customer ID",
        },
        wallet_id: {
          type: "string",
          description: "The wallet ID",
        },
      },
      required: ["customer_id", "wallet_id"],
    },
  },
  {
    name: "bridge_list_wallets",
    description: "List all wallets for a customer",
    inputSchema: {
      type: "object",
      properties: {
        customer_id: {
          type: "string",
          description: "The customer ID",
        },
      },
      required: ["customer_id"],
    },
  },
  /* DISABLED — write tool, creates fiat→stablecoin virtual account
  {
    name: "bridge_create_virtual_account",
    description:
      "Create a virtual account (fiat deposit address) that auto-converts to stablecoins",
    inputSchema: {
      type: "object",
      properties: {
        customer_id: {
          type: "string",
          description: "The customer ID",
        },
        source_currency: {
          type: "string",
          enum: ["usd", "eur", "mxn", "brl", "gbp"],
          description: "The fiat currency for deposits",
        },
        destination_currency: {
          type: "string",
          enum: ["usdc", "usdb", "eurc"],
          description: "The stablecoin to convert to",
        },
        destination_chain: {
          type: "string",
          enum: ["solana", "ethereum", "polygon", "base"],
          description: "The blockchain for the destination",
        },
        destination_address: {
          type: "string",
          description: "The crypto wallet address (or use bridge_wallet_id)",
        },
        bridge_wallet_id: {
          type: "string",
          description: "The Bridge wallet ID (or use destination_address)",
        },
        developer_fee_percent: {
          type: "string",
          description: "Developer fee percentage (e.g., '0.5')",
        },
      },
      required: [
        "customer_id",
        "source_currency",
        "destination_currency",
        "destination_chain",
      ],
    },
  },
  */
  {
    name: "bridge_get_virtual_account",
    description: "Get a virtual account by ID",
    inputSchema: {
      type: "object",
      properties: {
        customer_id: {
          type: "string",
          description: "The customer ID",
        },
        virtual_account_id: {
          type: "string",
          description: "The virtual account ID",
        },
      },
      required: ["customer_id", "virtual_account_id"],
    },
  },
  {
    name: "bridge_list_virtual_accounts",
    description: "List all virtual accounts for a customer",
    inputSchema: {
      type: "object",
      properties: {
        customer_id: {
          type: "string",
          description: "The customer ID",
        },
      },
      required: ["customer_id"],
    },
  },
  /* DISABLED — money movement, blocks until idempotency hardening lands
  {
    name: "bridge_create_transfer",
    description:
      "Create a transfer to move money (fiat-to-crypto, crypto-to-fiat, or crypto-to-crypto)",
    inputSchema: {
      type: "object",
      properties: {
        amount: {
          type: "string",
          description: "Amount to transfer (omit if flexible_amount is true)",
        },
        currency: {
          type: "string",
          description: "Transfer currency",
        },
        on_behalf_of: {
          type: "string",
          description: "Customer ID on whose behalf the transfer is made",
        },
        source_payment_rail: {
          type: "string",
          enum: [
            "ach_push",
            "ach_pull",
            "wire",
            "sepa",
            "spei",
            "pix",
            "ethereum",
            "polygon",
            "solana",
            "base",
            "bridge_wallet",
          ],
          description: "Source payment rail",
        },
        source_currency: {
          type: "string",
          description: "Source currency",
        },
        source_address: {
          type: "string",
          description: "Source crypto address (if applicable)",
        },
        source_external_account_id: {
          type: "string",
          description: "Source external account ID (if applicable)",
        },
        source_bridge_wallet_id: {
          type: "string",
          description: "Source Bridge wallet ID (if applicable)",
        },
        destination_payment_rail: {
          type: "string",
          enum: [
            "ach",
            "wire",
            "sepa",
            "spei",
            "pix",
            "ethereum",
            "polygon",
            "solana",
            "base",
            "bridge_wallet",
          ],
          description: "Destination payment rail",
        },
        destination_currency: {
          type: "string",
          description: "Destination currency",
        },
        destination_address: {
          type: "string",
          description: "Destination crypto address (if applicable)",
        },
        destination_external_account_id: {
          type: "string",
          description: "Destination external account ID (if applicable)",
        },
        destination_bridge_wallet_id: {
          type: "string",
          description: "Destination Bridge wallet ID (if applicable)",
        },
        developer_fee: {
          type: "string",
          description: "Fixed developer fee amount",
        },
        developer_fee_percent: {
          type: "string",
          description: "Developer fee percentage",
        },
        dry_run: {
          type: "boolean",
          description: "If true, validate without executing",
        },
      },
      required: [
        "on_behalf_of",
        "source_payment_rail",
        "source_currency",
        "destination_payment_rail",
        "destination_currency",
      ],
    },
  },
  */
  {
    name: "bridge_get_transfer",
    description: "Get a transfer by ID",
    inputSchema: {
      type: "object",
      properties: {
        transfer_id: {
          type: "string",
          description: "The transfer ID",
        },
      },
      required: ["transfer_id"],
    },
  },
  {
    name: "bridge_list_transfers",
    description: "List transfers with optional filtering by customer",
    inputSchema: {
      type: "object",
      properties: {
        customer_id: {
          type: "string",
          description: "Filter by customer ID",
        },
        cursor: {
          type: "string",
          description: "Pagination cursor",
        },
        limit: {
          type: "number",
          description: "Maximum number of results",
        },
      },
    },
  },
  /* DISABLED — write tool, links bank account (payout destination)
  {
    name: "bridge_create_external_account",
    description: "Link an external bank account to a customer for payouts",
    inputSchema: {
      type: "object",
      properties: {
        customer_id: {
          type: "string",
          description: "The customer ID",
        },
        currency: {
          type: "string",
          enum: ["usd", "eur", "mxn", "brl", "gbp"],
          description: "Account currency",
        },
        account_type: {
          type: "string",
          enum: ["us", "iban"],
          description: "Account type",
        },
        account_owner_name: {
          type: "string",
          description: "Name of account owner",
        },
        bank_name: {
          type: "string",
          description: "Bank name",
        },
        account_number: {
          type: "string",
          description: "Account number (for US accounts)",
        },
        routing_number: {
          type: "string",
          description: "Routing number (for US accounts)",
        },
        iban: {
          type: "string",
          description: "IBAN (for IBAN accounts)",
        },
        bic: {
          type: "string",
          description: "BIC/SWIFT code (for IBAN accounts)",
        },
      },
      required: [
        "customer_id",
        "currency",
        "account_type",
        "account_owner_name",
      ],
    },
  },
  */
  {
    name: "bridge_get_external_account",
    description: "Get an external account by ID",
    inputSchema: {
      type: "object",
      properties: {
        customer_id: {
          type: "string",
          description: "The customer ID",
        },
        external_account_id: {
          type: "string",
          description: "The external account ID",
        },
      },
      required: ["customer_id", "external_account_id"],
    },
  },
  {
    name: "bridge_list_external_accounts",
    description: "List all external accounts for a customer",
    inputSchema: {
      type: "object",
      properties: {
        customer_id: {
          type: "string",
          description: "The customer ID",
        },
      },
      required: ["customer_id"],
    },
  },
  /* DISABLED — write tool, creates webhook subscription
  {
    name: "bridge_create_webhook",
    description: "Create a webhook endpoint to receive Bridge events",
    inputSchema: {
      type: "object",
      properties: {
        url: {
          type: "string",
          description: "HTTPS URL to receive webhook events",
        },
        event_epoch: {
          type: "string",
          enum: ["webhook_creation", "account_creation"],
          description: "Starting point for receiving events",
        },
        event_categories: {
          type: "array",
          items: { type: "string" },
          description:
            "Categories of events to receive (e.g., ['transfer', 'customer'])",
        },
      },
      required: ["url", "event_epoch"],
    },
  },
  */
  {
    name: "bridge_get_webhook",
    description:
      "Get a webhook subscription by ID, including its public_key (PEM) used to verify event signatures.",
    inputSchema: {
      type: "object",
      properties: {
        webhook_id: { type: "string", description: "The webhook ID" },
      },
      required: ["webhook_id"],
    },
  },
  {
    name: "bridge_verify_webhook_signature",
    description:
      "Verify a Bridge.xyz webhook event signature locally (no network call). Pass the raw X-Webhook-Signature header value, the raw request body string, and the PEM public_key from GET /webhooks/{id}. Returns { valid: true, timestampMs } or { valid: false, reason }.",
    inputSchema: {
      type: "object",
      properties: {
        signature_header: {
          type: "string",
          description:
            "Raw X-Webhook-Signature header value (e.g., 't=1715526000000,v0=...')",
        },
        raw_body: {
          type: "string",
          description:
            "Exact raw request body as received from Bridge (do not JSON-parse before passing)",
        },
        public_key: {
          type: "string",
          description:
            "PEM-encoded public key from GET /webhooks/{id}.public_key",
        },
        max_age_ms: {
          type: "number",
          description:
            "Replay protection window in ms (default 600000 = 10 min)",
        },
      },
      required: ["signature_header", "raw_body", "public_key"],
    },
  },
  {
    name: "bridge_list_webhooks",
    description: "List all webhook endpoints",
    inputSchema: {
      type: "object",
      properties: {},
    },
  },
  {
    name: "bridge_get_exchange_rates",
    description: "Get current exchange rates between currencies",
    inputSchema: {
      type: "object",
      properties: {},
    },
  },
];

async function handleToolCall(
  name: string,
  args: Record<string, unknown>,
): Promise<string> {
  // --- Zod input validation (Fase 2 hardening) ---
  const schema = toolSchemas[name];
  if (!schema) {
    return JSON.stringify(
      redactObject({ error: true, message: `Unknown tool: ${name}` }),
      null,
      2,
    );
  }

  const parsed = schema.safeParse(args);
  if (!parsed.success) {
    return JSON.stringify(
      redactObject({
        error: true,
        message: "Invalid input",
        issues: parsed.error.issues,
      }),
      null,
      2,
    );
  }

  const validArgs = parsed.data as Record<string, unknown>;
  // ------------------------------------------------

  try {
    switch (name) {
      /* DISABLED — write handler, see tool definition above
      case "bridge_create_customer": {
        const address = args.street_line_1
          ? {
              street_line_1: args.street_line_1 as string,
              city: args.city as string,
              state: args.state as string | undefined,
              postal_code: args.postal_code as string,
              country: args.country as string,
            }
          : undefined;

        const data: CreateCustomerRequest =
          args.type === "individual"
            ? {
                type: "individual",
                first_name: args.first_name as string,
                last_name: args.last_name as string,
                email: args.email as string,
                phone: args.phone as string | undefined,
                address,
              }
            : {
                type: "business",
                business_name: args.business_name as string,
                email: args.email as string,
                phone: args.phone as string | undefined,
                address,
              };
        const result = await client.createCustomer(data);
        return JSON.stringify(result, null, 2);
      }
      */

      case "bridge_get_customer": {
        const result = await client.getCustomer(validArgs.customer_id as string);
        return JSON.stringify(result, null, 2);
      }

      case "bridge_list_customers": {
        const result = await client.listCustomers(
          validArgs.cursor as string | undefined,
          validArgs.limit as number | undefined,
        );
        return JSON.stringify(result, null, 2);
      }

      /* DISABLED — write handler
      case "bridge_create_wallet": {
        const data: CreateWalletRequest = {
          chain: args.chain as "solana" | "ethereum" | "polygon" | "base",
        };
        const result = await client.createWallet(
          args.customer_id as string,
          data,
        );
        return JSON.stringify(result, null, 2);
      }
      */

      case "bridge_get_wallet": {
        const result = await client.getWallet(
          validArgs.customer_id as string,
          validArgs.wallet_id as string,
        );
        return JSON.stringify(result, null, 2);
      }

      case "bridge_list_wallets": {
        const result = await client.listWallets(validArgs.customer_id as string);
        return JSON.stringify(result, null, 2);
      }

      /* DISABLED — write handler
      case "bridge_create_virtual_account": {
        const data: CreateVirtualAccountRequest = {
          developer_fee_percent: args.developer_fee_percent as
            | string
            | undefined,
          source: {
            currency: args.source_currency as
              | "usd"
              | "eur"
              | "mxn"
              | "brl"
              | "gbp",
          },
          destination: {
            currency: args.destination_currency as "usdc" | "usdb" | "eurc",
            payment_rail: args.destination_chain as
              | "solana"
              | "ethereum"
              | "polygon"
              | "base",
            address: args.destination_address as string | undefined,
            bridge_wallet_id: args.bridge_wallet_id as string | undefined,
          },
        };
        const result = await client.createVirtualAccount(
          args.customer_id as string,
          data,
        );
        return JSON.stringify(result, null, 2);
      }
      */

      case "bridge_get_virtual_account": {
        const result = await client.getVirtualAccount(
          validArgs.customer_id as string,
          validArgs.virtual_account_id as string,
        );
        return JSON.stringify(result, null, 2);
      }

      case "bridge_list_virtual_accounts": {
        const result = await client.listVirtualAccounts(
          validArgs.customer_id as string,
        );
        return JSON.stringify(result, null, 2);
      }

      /* DISABLED — money movement handler
      case "bridge_create_transfer": {
        const data: CreateTransferRequest = {
          amount: args.amount as string | undefined,
          currency: args.currency as string | undefined,
          on_behalf_of: args.on_behalf_of as string,
          developer_fee: args.developer_fee as string | undefined,
          developer_fee_percent: args.developer_fee_percent as
            | string
            | undefined,
          source: {
            payment_rail:
              args.source_payment_rail as CreateTransferRequest["source"]["payment_rail"],
            currency: args.source_currency as string,
            from_address: args.source_address as string | undefined,
            external_account_id: args.source_external_account_id as
              | string
              | undefined,
            bridge_wallet_id: args.source_bridge_wallet_id as
              | string
              | undefined,
          },
          destination: {
            payment_rail:
              args.destination_payment_rail as CreateTransferRequest["destination"]["payment_rail"],
            currency: args.destination_currency as string,
            to_address: args.destination_address as string | undefined,
            external_account_id: args.destination_external_account_id as
              | string
              | undefined,
            bridge_wallet_id: args.destination_bridge_wallet_id as
              | string
              | undefined,
          },
          dry_run: args.dry_run as boolean | undefined,
        };
        const result = await client.createTransfer(data);
        return JSON.stringify(result, null, 2);
      }
      */

      case "bridge_get_transfer": {
        const result = await client.getTransfer(validArgs.transfer_id as string);
        return JSON.stringify(result, null, 2);
      }

      case "bridge_list_transfers": {
        const result = await client.listTransfers(
          validArgs.customer_id as string | undefined,
          validArgs.cursor as string | undefined,
          validArgs.limit as number | undefined,
        );
        return JSON.stringify(result, null, 2);
      }

      /* DISABLED — write handler
      case "bridge_create_external_account": {
        const data: CreateExternalAccountRequest = {
          currency: args.currency as "usd" | "eur" | "mxn" | "brl" | "gbp",
          account_type: args.account_type as "us" | "iban",
          account_owner_name: args.account_owner_name as string,
          bank_name: args.bank_name as string | undefined,
          account_number: args.account_number as string | undefined,
          routing_number: args.routing_number as string | undefined,
          iban: args.iban as string | undefined,
          bic: args.bic as string | undefined,
        };
        const result = await client.createExternalAccount(
          args.customer_id as string,
          data,
        );
        return JSON.stringify(result, null, 2);
      }
      */

      case "bridge_get_external_account": {
        const result = await client.getExternalAccount(
          validArgs.customer_id as string,
          validArgs.external_account_id as string,
        );
        return JSON.stringify(result, null, 2);
      }

      case "bridge_list_external_accounts": {
        const result = await client.listExternalAccounts(
          validArgs.customer_id as string,
        );
        return JSON.stringify(result, null, 2);
      }

      /* DISABLED — write handler
      case "bridge_create_webhook": {
        const data: CreateWebhookRequest = {
          url: args.url as string,
          event_epoch: args.event_epoch as
            | "webhook_creation"
            | "account_creation",
          event_categories: args.event_categories as string[] | undefined,
        };
        const result = await client.createWebhook(data);
        return JSON.stringify(result, null, 2);
      }
      */

      case "bridge_get_webhook": {
        const result = await client.getWebhook(validArgs.webhook_id as string);
        return JSON.stringify(result, null, 2);
      }

      case "bridge_verify_webhook_signature": {
        const result = verifyWebhookSignature({
          signatureHeader: validArgs.signature_header as string,
          rawBody: validArgs.raw_body as string,
          publicKey: validArgs.public_key as string,
          maxAgeMs: validArgs.max_age_ms as number | undefined,
        });
        return JSON.stringify(result, null, 2);
      }

      case "bridge_list_webhooks": {
        const result = await client.listWebhooks();
        return JSON.stringify(result, null, 2);
      }

      case "bridge_get_exchange_rates": {
        const result = await client.getExchangeRates();
        return JSON.stringify(result, null, 2);
      }

      default:
        throw new Error(`Unknown tool: ${name}`);
    }
  } catch (error) {
    if (error instanceof BridgeApiError) {
      return JSON.stringify(
        redactObject({
          error: true,
          message: error.message,
          statusCode: error.statusCode,
          response: error.response,
        }),
        null,
        2,
      );
    }
    // Non-BridgeApiError: return structured error instead of crashing the MCP request.
    const err = error as Error | undefined;
    return JSON.stringify(
      redactObject({
        error: true,
        message: String(err?.message ?? error),
      }),
      null,
      2,
    );
  }
}

const server = new Server(
  {
    name: "bridge-mcp",
    version: "0.1.0",
  },
  {
    capabilities: {
      tools: {},
    },
  },
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools,
}));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;
  const result = await handleToolCall(name, args as Record<string, unknown>);
  return {
    content: [{ type: "text", text: result }],
  };
});

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("Bridge MCP server running on stdio");
}

main().catch((error) => {
  console.error(
    "Fatal error:",
    redactObject({ message: (error as Error)?.message, stack: (error as Error)?.stack }),
  );
  process.exit(1);
});
