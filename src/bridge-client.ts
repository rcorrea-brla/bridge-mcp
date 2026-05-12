/**
 * Bridge.xyz API Client
 * Wraps the Bridge.xyz REST API for stablecoin infrastructure
 */

import { fetchWithRetry } from "./http.js";
import { redactObject } from "./redact.js";

export interface BridgeConfig {
  apiKey: string;
  baseUrl?: string;
}

export interface Customer {
  id: string;
  type: "individual" | "business";
  kyc_status: string;
  tos_status: string;
  created_at: string;
  updated_at: string;
  first_name?: string;
  last_name?: string;
  email?: string;
  business_name?: string;
}

export interface CreateIndividualCustomerRequest {
  type: "individual";
  first_name: string;
  last_name: string;
  email: string;
  phone?: string;
  address?: {
    street_line_1: string;
    street_line_2?: string;
    city: string;
    state?: string;
    postal_code: string;
    country: string;
  };
  birth_date?: string;
  tax_identification_number?: string;
}

export interface CreateBusinessCustomerRequest {
  type: "business";
  business_name: string;
  email: string;
  phone?: string;
  address?: {
    street_line_1: string;
    street_line_2?: string;
    city: string;
    state?: string;
    postal_code: string;
    country: string;
  };
  ein?: string;
}

export type CreateCustomerRequest =
  | CreateIndividualCustomerRequest
  | CreateBusinessCustomerRequest;

export interface Wallet {
  id: string;
  customer_id: string;
  chain: string;
  address: string;
  created_at: string;
}

export interface CreateWalletRequest {
  chain: "solana" | "ethereum" | "polygon" | "base";
}

export interface VirtualAccount {
  id: string;
  status: string;
  customer_id: string;
  developer_fee_percent?: string;
  source_deposit_instructions: {
    currency: string;
    payment_rails: string[];
    bank_name?: string;
    bank_address?: string;
    bank_beneficiary_name?: string;
    bank_account_number?: string;
    bank_routing_number?: string;
    iban?: string;
    bic?: string;
  };
  destination: {
    currency: string;
    payment_rail: string;
    address?: string;
    bridge_wallet_id?: string;
  };
  created_at: string;
}

export interface CreateVirtualAccountRequest {
  developer_fee_percent?: string;
  source: {
    currency: "usd" | "eur" | "mxn" | "brl" | "gbp";
  };
  destination: {
    currency: "usdc" | "usdb" | "eurc";
    payment_rail: "solana" | "ethereum" | "polygon" | "base";
    address?: string;
    bridge_wallet_id?: string;
  };
}

export interface Transfer {
  id: string;
  client_reference_id?: string;
  amount: string;
  currency: string;
  on_behalf_of: string;
  developer_fee?: string;
  source: {
    payment_rail: string;
    currency: string;
    from_address?: string;
    external_account_id?: string;
    bridge_wallet_id?: string;
  };
  destination: {
    payment_rail: string;
    currency: string;
    to_address?: string;
    external_account_id?: string;
    bridge_wallet_id?: string;
  };
  state: string;
  source_deposit_instructions?: {
    payment_rail: string;
    currency: string;
    amount?: string;
    bank_name?: string;
    bank_address?: string;
    bank_account_number?: string;
    bank_routing_number?: string;
    to_address?: string;
  };
  receipt?: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface CreateTransferRequest {
  amount?: string;
  currency?: string;
  on_behalf_of: string;
  developer_fee?: string;
  developer_fee_percent?: string;
  source: {
    payment_rail:
      | "ach_push"
      | "ach_pull"
      | "wire"
      | "sepa"
      | "spei"
      | "pix"
      | "ethereum"
      | "polygon"
      | "solana"
      | "base"
      | "bridge_wallet";
    currency: string;
    from_address?: string;
    external_account_id?: string;
    bridge_wallet_id?: string;
  };
  destination: {
    payment_rail:
      | "ach"
      | "wire"
      | "sepa"
      | "spei"
      | "pix"
      | "ethereum"
      | "polygon"
      | "solana"
      | "base"
      | "bridge_wallet";
    currency: string;
    to_address?: string;
    external_account_id?: string;
    bridge_wallet_id?: string;
    wire_message?: string;
  };
  dry_run?: boolean;
  features?: {
    flexible_amount?: boolean;
    static_template?: boolean;
    allow_any_from_address?: boolean;
  };
}

export interface ExternalAccount {
  id: string;
  customer_id: string;
  account_type: string;
  currency: string;
  bank_name?: string;
  account_number_last_4?: string;
  routing_number?: string;
  iban?: string;
  created_at: string;
}

export interface CreateExternalAccountRequest {
  currency: "usd" | "eur" | "mxn" | "brl" | "gbp";
  account_type: "us" | "iban";
  bank_name?: string;
  account_owner_name: string;
  account_number?: string;
  routing_number?: string;
  iban?: string;
  bic?: string;
  address?: {
    street_line_1: string;
    street_line_2?: string;
    city: string;
    state?: string;
    postal_code: string;
    country: string;
  };
}

export interface Webhook {
  id: string;
  url: string;
  status: string;
  public_key: string;
  event_categories: string[];
}

export interface CreateWebhookRequest {
  url: string;
  event_epoch: "webhook_creation" | "account_creation";
  event_categories?: string[];
}

export interface ListResponse<T> {
  data: T[];
  has_more: boolean;
  cursor?: string;
}

export class BridgeApiError extends Error {
  public response?: unknown;

  constructor(
    message: string,
    public statusCode: number,
    response?: unknown,
  ) {
    super(message);
    this.name = "BridgeApiError";
    this.response = response !== undefined ? redactObject(response) : undefined;
  }
}

export class BridgeClient {
  private apiKey: string;
  private baseUrl: string;

  constructor(config: BridgeConfig) {
    this.apiKey = config.apiKey;
    this.baseUrl = config.baseUrl || "https://api.bridge.xyz/v0";
  }

  private async request<T>(
    method: string,
    path: string,
    body?: unknown,
    idempotencyKey?: string,
  ): Promise<T> {
    const url = `${this.baseUrl}${path}`;
    const headers: Record<string, string> = {
      "Api-Key": this.apiKey,
      "Content-Type": "application/json",
    };

    if (idempotencyKey) {
      headers["Idempotency-Key"] = idempotencyKey;
    }

    const response = await fetchWithRetry(url, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });

    const responseData = await response.json().catch(() => null);

    if (!response.ok) {
      throw new BridgeApiError(
        `Bridge API error: ${response.status} ${response.statusText}`,
        response.status,
        responseData,
      );
    }

    return responseData as T;
  }

  // ============ Customers ============

  /* DISABLED — write op, see TDD 2026-05-11-bridge-mcp-hardening.md (V2)
  async createCustomer(
    data: CreateCustomerRequest,
    idempotencyKey?: string,
  ): Promise<Customer> {
    return this.request<Customer>("POST", "/customers", data, idempotencyKey);
  }
  */

  async getCustomer(customerId: string): Promise<Customer> {
    return this.request<Customer>("GET", `/customers/${customerId}`);
  }

  async listCustomers(
    cursor?: string,
    limit?: number,
  ): Promise<ListResponse<Customer>> {
    const params = new URLSearchParams();
    if (cursor) params.set("cursor", cursor);
    if (limit) params.set("limit", limit.toString());
    const query = params.toString() ? `?${params.toString()}` : "";
    return this.request<ListResponse<Customer>>("GET", `/customers${query}`);
  }

  // ============ Wallets ============

  /* DISABLED — write op (V2)
  async createWallet(
    customerId: string,
    data: CreateWalletRequest,
    idempotencyKey?: string,
  ): Promise<Wallet> {
    return this.request<Wallet>(
      "POST",
      `/customers/${customerId}/wallets`,
      data,
      idempotencyKey,
    );
  }
  */

  async getWallet(customerId: string, walletId: string): Promise<Wallet> {
    return this.request<Wallet>(
      "GET",
      `/customers/${customerId}/wallets/${walletId}`,
    );
  }

  async listWallets(customerId: string): Promise<ListResponse<Wallet>> {
    return this.request<ListResponse<Wallet>>(
      "GET",
      `/customers/${customerId}/wallets`,
    );
  }

  // ============ Virtual Accounts ============

  /* DISABLED — write op (V2)
  async createVirtualAccount(
    customerId: string,
    data: CreateVirtualAccountRequest,
    idempotencyKey?: string,
  ): Promise<VirtualAccount> {
    return this.request<VirtualAccount>(
      "POST",
      `/customers/${customerId}/virtual_accounts`,
      data,
      idempotencyKey,
    );
  }
  */

  async getVirtualAccount(
    customerId: string,
    virtualAccountId: string,
  ): Promise<VirtualAccount> {
    return this.request<VirtualAccount>(
      "GET",
      `/customers/${customerId}/virtual_accounts/${virtualAccountId}`,
    );
  }

  async listVirtualAccounts(
    customerId: string,
  ): Promise<ListResponse<VirtualAccount>> {
    return this.request<ListResponse<VirtualAccount>>(
      "GET",
      `/customers/${customerId}/virtual_accounts`,
    );
  }

  // ============ Transfers ============

  /* DISABLED — money movement (V2, requires Idempotency-Key)
  async createTransfer(
    data: CreateTransferRequest,
    idempotencyKey?: string,
  ): Promise<Transfer> {
    return this.request<Transfer>("POST", "/transfers", data, idempotencyKey);
  }
  */

  async getTransfer(transferId: string): Promise<Transfer> {
    return this.request<Transfer>("GET", `/transfers/${transferId}`);
  }

  async listTransfers(
    customerId?: string,
    cursor?: string,
    limit?: number,
  ): Promise<ListResponse<Transfer>> {
    const params = new URLSearchParams();
    if (customerId) params.set("on_behalf_of", customerId);
    if (cursor) params.set("cursor", cursor);
    if (limit) params.set("limit", limit.toString());
    const query = params.toString() ? `?${params.toString()}` : "";
    return this.request<ListResponse<Transfer>>("GET", `/transfers${query}`);
  }

  // ============ External Accounts ============

  /* DISABLED — write op (V2)
  async createExternalAccount(
    customerId: string,
    data: CreateExternalAccountRequest,
    idempotencyKey?: string,
  ): Promise<ExternalAccount> {
    return this.request<ExternalAccount>(
      "POST",
      `/customers/${customerId}/external_accounts`,
      data,
      idempotencyKey,
    );
  }
  */

  async getExternalAccount(
    customerId: string,
    externalAccountId: string,
  ): Promise<ExternalAccount> {
    return this.request<ExternalAccount>(
      "GET",
      `/customers/${customerId}/external_accounts/${externalAccountId}`,
    );
  }

  async listExternalAccounts(
    customerId: string,
  ): Promise<ListResponse<ExternalAccount>> {
    return this.request<ListResponse<ExternalAccount>>(
      "GET",
      `/customers/${customerId}/external_accounts`,
    );
  }

  // ============ Webhooks ============

  /* DISABLED — write op (V2)
  async createWebhook(
    data: CreateWebhookRequest,
    idempotencyKey?: string,
  ): Promise<Webhook> {
    return this.request<Webhook>("POST", "/webhooks", data, idempotencyKey);
  }
  */

  async getWebhook(webhookId: string): Promise<Webhook> {
    return this.request<Webhook>("GET", `/webhooks/${webhookId}`);
  }

  async listWebhooks(): Promise<ListResponse<Webhook>> {
    return this.request<ListResponse<Webhook>>("GET", "/webhooks");
  }

  /* DISABLED — webhook lifecycle write ops (V2). Per scope decision 2026-05-12,
     V1 expõe somente reads. enable/disable/delete não são money movement, mas alteram
     estado da plataforma (silenciar/remover entrega de events) — mantidos até V2.
  async enableWebhook(webhookId: string): Promise<Webhook> {
    return this.request<Webhook>("PUT", `/webhooks/${webhookId}`, {
      status: "active",
    });
  }

  async disableWebhook(webhookId: string): Promise<Webhook> {
    return this.request<Webhook>("PUT", `/webhooks/${webhookId}`, {
      status: "disabled",
    });
  }

  async deleteWebhook(webhookId: string): Promise<void> {
    await this.request<void>("DELETE", `/webhooks/${webhookId}`);
  }
  */

  // ============ Exchange Rates ============

  async getExchangeRates(): Promise<Record<string, Record<string, string>>> {
    return this.request<Record<string, Record<string, string>>>(
      "GET",
      "/exchange_rates",
    );
  }
}
