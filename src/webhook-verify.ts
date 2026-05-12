/**
 * Bridge.xyz webhook signature verification helper.
 *
 * Implements the Bridge.xyz spec verbatim:
 *   - Header: X-Webhook-Signature
 *   - Format: t=<timestamp_ms>,v0=<base64_signature>
 *   - Algorithm: RSA-SHA256 with PKCS1v15 padding
 *   - Signed string: `${timestamp}.${rawBody}`
 *   - Public key: PEM-encoded SPKI (from GET /webhooks/{id}.public_key)
 *   - Replay protection: reject events older than maxAgeMs (default 10 min)
 *
 * Spec reference:
 *   https://apidocs.bridge.xyz/platform/additional-information/webhooks/signature
 */

import * as crypto from "node:crypto";

export interface VerifyWebhookSignatureArgs {
  /** Raw "X-Webhook-Signature" header value, e.g. "t=1715526000000,v0=..." */
  signatureHeader: string;
  /** Exact request body string as received (do not JSON-parse before passing) */
  rawBody: string;
  /** PEM-encoded public key from GET /webhooks/{id}.public_key */
  publicKey: string;
  /** Replay protection window in ms (default 600_000 = 10 minutes) */
  maxAgeMs?: number;
  /** Injectable clock for tests (default Date.now()) */
  now?: number;
}

export type VerifyResult =
  | { valid: true; timestampMs: number }
  | {
      valid: false;
      reason:
        | "missing_header"
        | "malformed_header"
        | "invalid_timestamp"
        | "expired"
        | "invalid_signature"
        | "verification_error";
      details?: string;
    };

/**
 * Verify a Bridge.xyz webhook event signature.
 *
 * Returns `{ valid: true, timestampMs }` on success, or
 * `{ valid: false, reason, details? }` on any failure.
 */
export function verifyWebhookSignature(
  args: VerifyWebhookSignatureArgs,
): VerifyResult {
  const { signatureHeader, rawBody, publicKey } = args;
  const maxAgeMs = args.maxAgeMs ?? 600_000;
  const now = args.now ?? Date.now();

  // 1. Missing / empty header
  if (!signatureHeader) {
    return { valid: false, reason: "malformed_header" };
  }

  // 2. Parse header: order-tolerant, whitespace-tolerant
  //    Expected: "t=<ms>,v0=<base64>" or "v0=<base64>,t=<ms>"
  const parts = signatureHeader.split(",").map((p) => p.trim());
  if (parts.length < 2) {
    return { valid: false, reason: "malformed_header" };
  }

  let rawTimestamp: string | undefined;
  let base64Signature: string | undefined;

  for (const part of parts) {
    const eqIdx = part.indexOf("=");
    if (eqIdx === -1) continue;
    const key = part.slice(0, eqIdx).trim();
    const value = part.slice(eqIdx + 1).trim();
    if (key === "t") rawTimestamp = value;
    if (key === "v0") base64Signature = value;
  }

  if (rawTimestamp === undefined || base64Signature === undefined) {
    return { valid: false, reason: "malformed_header" };
  }

  // 3. Parse timestamp
  const timestampMs = parseInt(rawTimestamp, 10);
  if (isNaN(timestampMs) || timestampMs < 0) {
    return { valid: false, reason: "invalid_timestamp" };
  }

  // 4. Replay protection — use Math.abs to handle clock skew in both directions
  if (Math.abs(now - timestampMs) > maxAgeMs) {
    return { valid: false, reason: "expired" };
  }

  // 5. Verify signature
  const signedString = `${timestampMs}.${rawBody}`;

  try {
    const verifier = crypto.createVerify("RSA-SHA256");
    verifier.update(signedString);
    verifier.end();
    const ok = verifier.verify(publicKey, base64Signature, "base64");

    if (ok) {
      return { valid: true, timestampMs };
    } else {
      return { valid: false, reason: "invalid_signature" };
    }
  } catch (err) {
    const error = err as Error | undefined;
    return {
      valid: false,
      reason: "verification_error",
      details: error?.message ?? String(err),
    };
  }
}
