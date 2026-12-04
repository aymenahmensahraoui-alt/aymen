/**
 * Verifies that a request really comes from Vapi.
 * Source (docs.vapi.ai/server-url/end-of-call-report): HMAC credential ->
 *   x-timestamp = unix ms, x-signature = hex HMAC-SHA256 of `${x-timestamp}.${rawBody}`.
 * Fallback: Bearer token credential (Authorization: Bearer <VAPI_SERVER_SECRET>).
 * Setup: create a custom credential in Vapi with the same secret and set server.credentialId.
 */
import { createHmac, timingSafeEqual } from "node:crypto";

const MAX_SKEW_MS = 10 * 60 * 1000; // generous: retries reuse the original timestamp

function safeEqual(a: string, b: string) {
  const A = Buffer.from(a);
  const B = Buffer.from(b);
  return A.length === B.length && timingSafeEqual(A, B);
}

export function verifyVapiRequest(headers: Headers, rawBody: string, secret: string | undefined, now = Date.now()): boolean {
  if (!secret) return false; // fail closed
  const sig = headers.get("x-signature");
  const ts = headers.get("x-timestamp");
  if (sig && ts) {
    const t = Number(ts);
    if (!Number.isFinite(t) || Math.abs(now - t) > MAX_SKEW_MS) return false;
    const expected = createHmac("sha256", secret).update(`${ts}.${rawBody}`).digest("hex");
    return safeEqual(sig, expected);
  }
  const auth = headers.get("authorization");
  if (auth?.startsWith("Bearer ")) return safeEqual(auth.slice(7), secret);
  return false;
}

export function signForTest(rawBody: string, secret: string, ts = Date.now()) {
  return { "x-timestamp": String(ts), "x-signature": createHmac("sha256", secret).update(`${ts}.${rawBody}`).digest("hex") };
}
