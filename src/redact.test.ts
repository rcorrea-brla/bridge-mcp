import { describe, it, expect } from "vitest";
import { redactObject } from "./redact.js";

describe("redactObject", () => {
  it("masks account_number with last-4 suffix", () => {
    const result = redactObject({ account_number: "1234567890" });
    expect(result).toEqual({ account_number: "[REDACTED:****7890]" });
  });

  it("masks nested iban at any depth", () => {
    const result = redactObject({ data: { iban: "DE89370400440532013000" } });
    expect((result as any).data.iban).toMatch(/^\[REDACTED:\*\*\*\*3000\]$/);
  });

  it("redacts each element in an array", () => {
    const result = redactObject([
      { ssn: "111223333" },
      { ssn: "999887777" },
    ]) as any[];
    expect(result[0].ssn).toMatch(/^\[REDACTED:\*\*\*\*3333\]$/);
    expect(result[1].ssn).toMatch(/^\[REDACTED:\*\*\*\*7777\]$/);
  });

  it("matches snake_case key case-insensitively (IBAN)", () => {
    const result = redactObject({ IBAN: "GB33BUKB20201555555555" }) as any;
    expect(result.IBAN).toMatch(/^\[REDACTED/);
  });

  it("matches camelCase variant accountNumber → account_number", () => {
    const result = redactObject({ accountNumber: "9876543210" }) as any;
    expect(result.accountNumber).toMatch(/^\[REDACTED:\*\*\*\*3210\]$/);
  });

  it("matches mixed-case Account_Number", () => {
    const result = redactObject({ Account_Number: "1111222233334444" }) as any;
    expect(result.Account_Number).toMatch(/^\[REDACTED:\*\*\*\*4444\]$/);
  });

  it("uses [REDACTED] for string value shorter than 4 chars", () => {
    const result = redactObject({ ssn: "12" }) as any;
    expect(result.ssn).toBe("[REDACTED]");
  });

  it("uses [REDACTED] for non-string sensitive value (object)", () => {
    const result = redactObject({ birth_date: { year: 1990 } }) as any;
    expect(result.birth_date).toBe("[REDACTED]");
  });

  it("uses [REDACTED] for numeric sensitive value", () => {
    const result = redactObject({ routing_number: 123456789 }) as any;
    expect(result.routing_number).toBe("[REDACTED]");
  });

  it("preserves non-sensitive keys untouched", () => {
    const result = redactObject({
      email: "x@y.com",
      account_number: "12345678",
    }) as any;
    expect(result.email).toBe("x@y.com");
    expect(result.account_number).toMatch(/^\[REDACTED:\*\*\*\*5678\]$/);
  });

  it("returns top-level primitive unchanged", () => {
    expect(redactObject("hello")).toBe("hello");
    expect(redactObject(42)).toBe(42);
    expect(redactObject(true)).toBe(true);
    expect(redactObject(null)).toBe(null);
  });

  it("handles top-level array with sensitive objects", () => {
    const result = redactObject([{ ssn: "111223333" }]) as any[];
    expect(result[0].ssn).toMatch(/^\[REDACTED:\*\*\*\*3333\]$/);
  });

  it("handles circular references without infinite loop", () => {
    const obj: any = { name: "test" };
    obj.self = obj;
    const result = redactObject(obj) as any;
    expect(result.name).toBe("test");
    expect(result.self).toBe("[CIRCULAR]");
  });

  it("does not mutate the original input", () => {
    const original = { account_number: "9999888877776666", safe: "data" };
    const copy = { ...original };
    redactObject(original);
    expect(original).toEqual(copy);
  });

  it("masks all recognised sensitive key types", () => {
    const input = {
      routing_number: "021000021",
      bic: "DEUTDEDB",
      swift: "CHASUS33",
      tax_identification_number: "12-3456789",
      ein: "98-7654321",
      bank_account_number: "000123456789",
      full_account_number: "000000012345",
      date_of_birth: "1990-01-15",
    };
    const result = redactObject(input) as any;
    for (const key of Object.keys(input)) {
      expect(result[key]).toMatch(/^\[REDACTED/);
    }
  });

  it("preserves string value exactly 3 chars as [REDACTED]", () => {
    const result = redactObject({ ssn: "123" }) as any;
    expect(result.ssn).toBe("[REDACTED]");
  });

  it("includes last-4 for value exactly 4 chars", () => {
    const result = redactObject({ iban: "1234" }) as any;
    expect(result.iban).toBe("[REDACTED:****1234]");
  });
});
