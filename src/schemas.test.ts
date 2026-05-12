import { describe, it, expect } from "vitest";
import { toolSchemas } from "./schemas.js";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function ok(tool: string, input: unknown) {
  const result = toolSchemas[tool].safeParse(input);
  expect(result.success, JSON.stringify((result as any).error?.issues)).toBe(
    true,
  );
}

function fail(tool: string, input: unknown) {
  expect(toolSchemas[tool].safeParse(input).success).toBe(false);
}

// ---------------------------------------------------------------------------
// bridge_get_customer
// ---------------------------------------------------------------------------

describe("bridge_get_customer", () => {
  it("accepts valid customer_id", () => {
    ok("bridge_get_customer", { customer_id: "cust_abc123" });
  });

  it("rejects missing customer_id", () => {
    fail("bridge_get_customer", {});
  });

  it("rejects wrong type for customer_id", () => {
    fail("bridge_get_customer", { customer_id: 42 });
  });

  it("rejects extra unknown fields", () => {
    fail("bridge_get_customer", { customer_id: "cust_abc", extra: "field" });
  });

  it("rejects empty string customer_id", () => {
    fail("bridge_get_customer", { customer_id: "" });
  });
});

// ---------------------------------------------------------------------------
// bridge_list_customers
// ---------------------------------------------------------------------------

describe("bridge_list_customers", () => {
  it("accepts empty object (all optional)", () => {
    ok("bridge_list_customers", {});
  });

  it("accepts cursor and limit", () => {
    ok("bridge_list_customers", { cursor: "tok_abc", limit: 50 });
  });

  it("rejects non-integer limit", () => {
    fail("bridge_list_customers", { limit: 1.5 });
  });

  it("rejects limit above 1000", () => {
    fail("bridge_list_customers", { limit: 1001 });
  });

  it("rejects limit of zero", () => {
    fail("bridge_list_customers", { limit: 0 });
  });

  it("rejects negative limit", () => {
    fail("bridge_list_customers", { limit: -1 });
  });

  it("rejects wrong type for limit", () => {
    fail("bridge_list_customers", { limit: "ten" });
  });

  it("rejects extra fields", () => {
    fail("bridge_list_customers", { cursor: "tok", limit: 10, extra: true });
  });
});

// ---------------------------------------------------------------------------
// bridge_get_wallet
// ---------------------------------------------------------------------------

describe("bridge_get_wallet", () => {
  it("accepts valid ids", () => {
    ok("bridge_get_wallet", {
      customer_id: "cust_1",
      wallet_id: "wall_1",
    });
  });

  it("rejects missing wallet_id", () => {
    fail("bridge_get_wallet", { customer_id: "cust_1" });
  });

  it("rejects missing customer_id", () => {
    fail("bridge_get_wallet", { wallet_id: "wall_1" });
  });

  it("rejects extra fields", () => {
    fail("bridge_get_wallet", {
      customer_id: "cust_1",
      wallet_id: "wall_1",
      extra: "x",
    });
  });

  it("rejects wrong type for wallet_id", () => {
    fail("bridge_get_wallet", { customer_id: "cust_1", wallet_id: 999 });
  });
});

// ---------------------------------------------------------------------------
// bridge_list_wallets
// ---------------------------------------------------------------------------

describe("bridge_list_wallets", () => {
  it("accepts valid customer_id", () => {
    ok("bridge_list_wallets", { customer_id: "cust_1" });
  });

  it("rejects missing customer_id", () => {
    fail("bridge_list_wallets", {});
  });

  it("rejects extra fields", () => {
    fail("bridge_list_wallets", { customer_id: "cust_1", extra: "x" });
  });
});

// ---------------------------------------------------------------------------
// bridge_get_virtual_account
// ---------------------------------------------------------------------------

describe("bridge_get_virtual_account", () => {
  it("accepts valid ids", () => {
    ok("bridge_get_virtual_account", {
      customer_id: "cust_1",
      virtual_account_id: "va_1",
    });
  });

  it("rejects missing virtual_account_id", () => {
    fail("bridge_get_virtual_account", { customer_id: "cust_1" });
  });

  it("rejects extra fields", () => {
    fail("bridge_get_virtual_account", {
      customer_id: "cust_1",
      virtual_account_id: "va_1",
      extra: "x",
    });
  });

  it("rejects wrong type for virtual_account_id", () => {
    fail("bridge_get_virtual_account", {
      customer_id: "cust_1",
      virtual_account_id: null,
    });
  });
});

// ---------------------------------------------------------------------------
// bridge_list_virtual_accounts
// ---------------------------------------------------------------------------

describe("bridge_list_virtual_accounts", () => {
  it("accepts valid customer_id", () => {
    ok("bridge_list_virtual_accounts", { customer_id: "cust_1" });
  });

  it("rejects missing customer_id", () => {
    fail("bridge_list_virtual_accounts", {});
  });

  it("rejects extra fields", () => {
    fail("bridge_list_virtual_accounts", {
      customer_id: "cust_1",
      extra: "x",
    });
  });
});

// ---------------------------------------------------------------------------
// bridge_get_transfer
// ---------------------------------------------------------------------------

describe("bridge_get_transfer", () => {
  it("accepts valid transfer_id", () => {
    ok("bridge_get_transfer", { transfer_id: "txfr_abc" });
  });

  it("rejects missing transfer_id", () => {
    fail("bridge_get_transfer", {});
  });

  it("rejects wrong type for transfer_id", () => {
    fail("bridge_get_transfer", { transfer_id: 123 });
  });

  it("rejects extra fields", () => {
    fail("bridge_get_transfer", { transfer_id: "txfr_abc", extra: true });
  });
});

// ---------------------------------------------------------------------------
// bridge_list_transfers
// ---------------------------------------------------------------------------

describe("bridge_list_transfers", () => {
  it("accepts empty object (all optional)", () => {
    ok("bridge_list_transfers", {});
  });

  it("accepts all optional fields", () => {
    ok("bridge_list_transfers", {
      customer_id: "cust_1",
      cursor: "tok_abc",
      limit: 25,
    });
  });

  it("rejects limit of 1001", () => {
    fail("bridge_list_transfers", { limit: 1001 });
  });

  it("rejects wrong type for limit", () => {
    fail("bridge_list_transfers", { limit: "many" });
  });

  it("rejects extra fields", () => {
    fail("bridge_list_transfers", { customer_id: "cust_1", bogus: "x" });
  });
});

// ---------------------------------------------------------------------------
// bridge_get_external_account
// ---------------------------------------------------------------------------

describe("bridge_get_external_account", () => {
  it("accepts valid ids", () => {
    ok("bridge_get_external_account", {
      customer_id: "cust_1",
      external_account_id: "ea_1",
    });
  });

  it("rejects missing external_account_id", () => {
    fail("bridge_get_external_account", { customer_id: "cust_1" });
  });

  it("rejects extra fields", () => {
    fail("bridge_get_external_account", {
      customer_id: "cust_1",
      external_account_id: "ea_1",
      extra: "x",
    });
  });

  it("rejects wrong type for external_account_id", () => {
    fail("bridge_get_external_account", {
      customer_id: "cust_1",
      external_account_id: false,
    });
  });
});

// ---------------------------------------------------------------------------
// bridge_list_external_accounts
// ---------------------------------------------------------------------------

describe("bridge_list_external_accounts", () => {
  it("accepts valid customer_id", () => {
    ok("bridge_list_external_accounts", { customer_id: "cust_1" });
  });

  it("rejects missing customer_id", () => {
    fail("bridge_list_external_accounts", {});
  });

  it("rejects extra fields", () => {
    fail("bridge_list_external_accounts", {
      customer_id: "cust_1",
      extra: "x",
    });
  });
});

// ---------------------------------------------------------------------------
// bridge_get_webhook
// ---------------------------------------------------------------------------

describe("bridge_get_webhook", () => {
  it("accepts valid webhook_id", () => {
    ok("bridge_get_webhook", { webhook_id: "wh_abc123" });
  });

  it("rejects missing webhook_id", () => {
    fail("bridge_get_webhook", {});
  });

  it("rejects wrong type for webhook_id", () => {
    fail("bridge_get_webhook", { webhook_id: 42 });
  });

  it("rejects extra unknown fields", () => {
    fail("bridge_get_webhook", { webhook_id: "wh_abc", extra: "field" });
  });

  it("rejects empty string webhook_id", () => {
    fail("bridge_get_webhook", { webhook_id: "" });
  });
});

// ---------------------------------------------------------------------------
// bridge_verify_webhook_signature
// ---------------------------------------------------------------------------

describe("bridge_verify_webhook_signature", () => {
  it("accepts all required fields", () => {
    ok("bridge_verify_webhook_signature", {
      signature_header: "t=123,v0=abc",
      raw_body: '{"event":"test"}',
      public_key: "-----BEGIN PUBLIC KEY-----\nMIIB...\n-----END PUBLIC KEY-----",
    });
  });

  it("accepts empty raw_body (valid — Bridge may send empty body)", () => {
    ok("bridge_verify_webhook_signature", {
      signature_header: "t=123,v0=abc",
      raw_body: "",
      public_key: "-----BEGIN PUBLIC KEY-----\nMIIB...\n-----END PUBLIC KEY-----",
    });
  });

  it("accepts optional max_age_ms", () => {
    ok("bridge_verify_webhook_signature", {
      signature_header: "t=123,v0=abc",
      raw_body: "{}",
      public_key: "-----BEGIN PUBLIC KEY-----\nMIIB...\n-----END PUBLIC KEY-----",
      max_age_ms: 30_000,
    });
  });

  it("rejects missing signature_header", () => {
    fail("bridge_verify_webhook_signature", {
      raw_body: "{}",
      public_key: "pem",
    });
  });

  it("rejects empty signature_header", () => {
    fail("bridge_verify_webhook_signature", {
      signature_header: "",
      raw_body: "{}",
      public_key: "pem",
    });
  });

  it("rejects missing public_key", () => {
    fail("bridge_verify_webhook_signature", {
      signature_header: "t=123,v0=abc",
      raw_body: "{}",
    });
  });

  it("rejects empty public_key", () => {
    fail("bridge_verify_webhook_signature", {
      signature_header: "t=123,v0=abc",
      raw_body: "{}",
      public_key: "",
    });
  });

  it("rejects wrong type for max_age_ms (string)", () => {
    fail("bridge_verify_webhook_signature", {
      signature_header: "t=123,v0=abc",
      raw_body: "{}",
      public_key: "pem",
      max_age_ms: "600000",
    });
  });

  it("rejects non-integer max_age_ms", () => {
    fail("bridge_verify_webhook_signature", {
      signature_header: "t=123,v0=abc",
      raw_body: "{}",
      public_key: "pem",
      max_age_ms: 600.5,
    });
  });

  it("rejects zero max_age_ms (must be positive)", () => {
    fail("bridge_verify_webhook_signature", {
      signature_header: "t=123,v0=abc",
      raw_body: "{}",
      public_key: "pem",
      max_age_ms: 0,
    });
  });

  it("rejects extra unknown fields", () => {
    fail("bridge_verify_webhook_signature", {
      signature_header: "t=123,v0=abc",
      raw_body: "{}",
      public_key: "pem",
      extra: "field",
    });
  });
});

// ---------------------------------------------------------------------------
// bridge_list_webhooks  (no-input tool)
// ---------------------------------------------------------------------------

describe("bridge_list_webhooks", () => {
  it("accepts empty object", () => {
    ok("bridge_list_webhooks", {});
  });

  it("accepts undefined (omitted args)", () => {
    ok("bridge_list_webhooks", undefined);
  });

  it("rejects extra fields", () => {
    fail("bridge_list_webhooks", { extra: "x" });
  });
});

// ---------------------------------------------------------------------------
// bridge_get_exchange_rates  (no-input tool)
// ---------------------------------------------------------------------------

describe("bridge_get_exchange_rates", () => {
  it("accepts empty object", () => {
    ok("bridge_get_exchange_rates", {});
  });

  it("accepts undefined (omitted args)", () => {
    ok("bridge_get_exchange_rates", undefined);
  });

  it("rejects extra fields", () => {
    fail("bridge_get_exchange_rates", { currency: "usd" });
  });
});
