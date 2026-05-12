/**
 * Tests for verifyWebhookSignature (Bridge.xyz webhook spec).
 *
 * A real RSA-2048 keypair is generated once at module load time.
 * Tests sign payloads with the private key and verify with the public key —
 * no mocking of crypto internals.
 */

import { describe, it, expect, beforeAll } from "vitest";
import * as crypto from "node:crypto";
import { verifyWebhookSignature } from "./webhook-verify.js";

// ---------------------------------------------------------------------------
// Test keypair (generated once per test run)
// ---------------------------------------------------------------------------

let publicKeyPem: string;
let privateKeyPem: string;

beforeAll(() => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });
  publicKeyPem = publicKey as string;
  privateKeyPem = privateKey as string;
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Sign `${timestamp}.${body}` with the test private key → base64 signature */
function sign(timestamp: number, body: string): string {
  const signer = crypto.createSign("RSA-SHA256");
  signer.update(`${timestamp}.${body}`);
  signer.end();
  return signer.sign(privateKeyPem, "base64");
}

/** Build a valid X-Webhook-Signature header value */
function makeHeader(timestamp: number, body: string): string {
  return `t=${timestamp},v0=${sign(timestamp, body)}`;
}

const NOW = 1_715_526_000_000; // fixed reference point for injectable clock
const BODY = '{"event":"transfer.completed","id":"evt_123"}';

// ---------------------------------------------------------------------------
// Happy path
// ---------------------------------------------------------------------------

describe("valid signature", () => {
  it("returns { valid: true, timestampMs } for a correctly signed payload", () => {
    const header = makeHeader(NOW, BODY);
    const result = verifyWebhookSignature({
      signatureHeader: header,
      rawBody: BODY,
      publicKey: publicKeyPem,
      now: NOW,
    });
    expect(result).toEqual({ valid: true, timestampMs: NOW });
  });

  it("accepts an empty body string", () => {
    const header = makeHeader(NOW, "");
    const result = verifyWebhookSignature({
      signatureHeader: header,
      rawBody: "",
      publicKey: publicKeyPem,
      now: NOW,
    });
    expect(result).toEqual({ valid: true, timestampMs: NOW });
  });
});

// ---------------------------------------------------------------------------
// Header parsing
// ---------------------------------------------------------------------------

describe("missing / malformed header", () => {
  it("returns malformed_header for an empty string", () => {
    const result = verifyWebhookSignature({
      signatureHeader: "",
      rawBody: BODY,
      publicKey: publicKeyPem,
      now: NOW,
    });
    expect(result).toEqual({ valid: false, reason: "malformed_header" });
  });

  it("returns malformed_header for 'foo=bar' (no t or v0)", () => {
    const result = verifyWebhookSignature({
      signatureHeader: "foo=bar,baz=qux",
      rawBody: BODY,
      publicKey: publicKeyPem,
      now: NOW,
    });
    expect(result).toEqual({ valid: false, reason: "malformed_header" });
  });

  it("returns malformed_header when only t is present", () => {
    const result = verifyWebhookSignature({
      signatureHeader: `t=${NOW}`,
      rawBody: BODY,
      publicKey: publicKeyPem,
      now: NOW,
    });
    expect(result).toEqual({ valid: false, reason: "malformed_header" });
  });

  it("returns malformed_header when only v0 is present", () => {
    const sig = sign(NOW, BODY);
    const result = verifyWebhookSignature({
      signatureHeader: `v0=${sig}`,
      rawBody: BODY,
      publicKey: publicKeyPem,
      now: NOW,
    });
    expect(result).toEqual({ valid: false, reason: "malformed_header" });
  });
});

describe("order-tolerant header parsing", () => {
  it("accepts v0=...,t=... (reversed order)", () => {
    const sig = sign(NOW, BODY);
    const header = `v0=${sig},t=${NOW}`;
    const result = verifyWebhookSignature({
      signatureHeader: header,
      rawBody: BODY,
      publicKey: publicKeyPem,
      now: NOW,
    });
    expect(result).toEqual({ valid: true, timestampMs: NOW });
  });
});

describe("whitespace-tolerant header parsing", () => {
  it("accepts 't = 123, v0 = <sig>' with spaces around = and ,", () => {
    const sig = sign(NOW, BODY);
    const header = `t = ${NOW} , v0 = ${sig}`;
    const result = verifyWebhookSignature({
      signatureHeader: header,
      rawBody: BODY,
      publicKey: publicKeyPem,
      now: NOW,
    });
    expect(result).toEqual({ valid: true, timestampMs: NOW });
  });
});

// ---------------------------------------------------------------------------
// Timestamp validation
// ---------------------------------------------------------------------------

describe("invalid_timestamp", () => {
  it("returns invalid_timestamp when t is not a number", () => {
    const sig = sign(NOW, BODY);
    const result = verifyWebhookSignature({
      signatureHeader: `t=notanumber,v0=${sig}`,
      rawBody: BODY,
      publicKey: publicKeyPem,
      now: NOW,
    });
    expect(result).toEqual({ valid: false, reason: "invalid_timestamp" });
  });

  it("returns invalid_timestamp for negative timestamp", () => {
    const sig = sign(-1, BODY);
    const result = verifyWebhookSignature({
      signatureHeader: `t=-1,v0=${sig}`,
      rawBody: BODY,
      publicKey: publicKeyPem,
      now: NOW,
    });
    expect(result).toEqual({ valid: false, reason: "invalid_timestamp" });
  });
});

// ---------------------------------------------------------------------------
// Replay protection
// ---------------------------------------------------------------------------

describe("expired", () => {
  it("returns expired when timestamp is older than maxAgeMs", () => {
    const oldTimestamp = NOW - 600_001; // 1 ms beyond the 10-min window
    const header = makeHeader(oldTimestamp, BODY);
    const result = verifyWebhookSignature({
      signatureHeader: header,
      rawBody: BODY,
      publicKey: publicKeyPem,
      now: NOW,
    });
    expect(result).toEqual({ valid: false, reason: "expired" });
  });

  it("returns expired when timestamp is newer than maxAgeMs ahead", () => {
    const futureTimestamp = NOW + 600_001; // 1 ms ahead beyond window
    const header = makeHeader(futureTimestamp, BODY);
    const result = verifyWebhookSignature({
      signatureHeader: header,
      rawBody: BODY,
      publicKey: publicKeyPem,
      now: NOW,
    });
    expect(result).toEqual({ valid: false, reason: "expired" });
  });

  it("accepts timestamp exactly at the boundary (maxAgeMs ms old)", () => {
    const boundaryTimestamp = NOW - 600_000;
    const header = makeHeader(boundaryTimestamp, BODY);
    const result = verifyWebhookSignature({
      signatureHeader: header,
      rawBody: BODY,
      publicKey: publicKeyPem,
      now: NOW,
    });
    expect(result).toEqual({ valid: true, timestampMs: boundaryTimestamp });
  });

  it("respects a custom maxAgeMs", () => {
    const timestamp = NOW - 5_000; // 5 seconds old
    const header = makeHeader(timestamp, BODY);
    // window of only 3 seconds → should be expired
    const result = verifyWebhookSignature({
      signatureHeader: header,
      rawBody: BODY,
      publicKey: publicKeyPem,
      now: NOW,
      maxAgeMs: 3_000,
    });
    expect(result).toEqual({ valid: false, reason: "expired" });
  });
});

// ---------------------------------------------------------------------------
// Signature verification failures
// ---------------------------------------------------------------------------

describe("invalid_signature", () => {
  it("returns invalid_signature when body is tampered", () => {
    const header = makeHeader(NOW, BODY);
    const result = verifyWebhookSignature({
      signatureHeader: header,
      rawBody: BODY + " tampered",
      publicKey: publicKeyPem,
      now: NOW,
    });
    expect(result).toEqual({ valid: false, reason: "invalid_signature" });
  });

  it("returns invalid_signature when a different public key is used", () => {
    // Generate a completely different keypair
    const { publicKey: otherPublicKey } = crypto.generateKeyPairSync("rsa", {
      modulusLength: 2048,
      publicKeyEncoding: { type: "spki", format: "pem" },
      privateKeyEncoding: { type: "pkcs8", format: "pem" },
    });
    const header = makeHeader(NOW, BODY);
    const result = verifyWebhookSignature({
      signatureHeader: header,
      rawBody: BODY,
      publicKey: otherPublicKey as string,
      now: NOW,
    });
    expect(result).toEqual({ valid: false, reason: "invalid_signature" });
  });
});

describe("verification_error", () => {
  it("returns verification_error for invalid base64 signature", () => {
    // "!!!" is not valid base64
    const result = verifyWebhookSignature({
      signatureHeader: `t=${NOW},v0=!!!notbase64!!!`,
      rawBody: BODY,
      publicKey: publicKeyPem,
      now: NOW,
    });
    expect(result.valid).toBe(false);
    if (!result.valid) {
      // Node may return invalid_signature or verification_error depending on
      // how it handles malformed base64; both are acceptable here.
      expect(["verification_error", "invalid_signature"]).toContain(
        result.reason,
      );
    }
  });

  it("returns verification_error for a malformed PEM public key", () => {
    const header = makeHeader(NOW, BODY);
    const result = verifyWebhookSignature({
      signatureHeader: header,
      rawBody: BODY,
      publicKey: "-----BEGIN PUBLIC KEY-----\nNOT_VALID_BASE64\n-----END PUBLIC KEY-----",
      now: NOW,
    });
    expect(result.valid).toBe(false);
    if (!result.valid) {
      expect(result.reason).toBe("verification_error");
    }
  });
});
