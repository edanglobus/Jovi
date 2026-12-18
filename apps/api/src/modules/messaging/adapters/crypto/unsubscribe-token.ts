// The opaque token in email unsubscribe links (B125): "v1." + base64url(iv | ciphertext | tag),
// AES-256-GCM of {b: businessId, e: email}. Encrypted so no address shows in any URL; the GCM
// tag signs it, so a changed token reads as null. No expiry: CAN-SPAM wants old links to work.
// Spec: agent-os/specs/2026-12-15-1950-email-unsubscribe
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from "node:crypto";
import { z } from "zod";

const PREFIX = "v1.";
const IV_BYTES = 12;
const TAG_BYTES = 16;
const MAX_TOKEN_LENGTH = 700;
const BASE64URL = /^[A-Za-z0-9_-]+$/;

const content = z.object({ b: z.uuid(), e: z.string().min(1) });

export interface UnsubscribeTarget {
  businessId: string;
  email: string;
}

const keyOf = (secret: string) =>
  createHash("sha256").update(`jovi-email-link-v1:${secret}`).digest();

/** Lower case and trimmed, the way B124 saves a customer email. */
export const normalEmail = (email: string) => email.trim().toLowerCase();

const plainOf = (businessId: string, email: string) =>
  JSON.stringify({ b: businessId, e: normalEmail(email) });

export function makeUnsubscribeToken(secret: string, businessId: string, email: string): string {
  return seal(secret, plainOf(businessId, email), randomBytes(IV_BYTES));
}

/**
 * The same token every time for one business and address. For an email sent with an idempotency
 * key: a retry must send the same body, or the provider refuses the key (B128). The iv comes from
 * an HMAC of the content, so it repeats only with the same content (no GCM nonce reuse).
 */
export function makeStableUnsubscribeToken(
  secret: string,
  businessId: string,
  email: string,
): string {
  const plain = plainOf(businessId, email);
  const iv = createHmac("sha256", `jovi-email-link-iv-v1:${secret}`)
    .update(plain)
    .digest()
    .subarray(0, IV_BYTES);
  return seal(secret, plain, iv);
}

function seal(secret: string, plain: string, iv: Buffer): string {
  const cipher = createCipheriv("aes-256-gcm", keyOf(secret), iv);
  const sealed = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return PREFIX + Buffer.concat([iv, sealed, cipher.getAuthTag()]).toString("base64url");
}

/** The business and address, or null for any token we did not make. Never throws. */
export function readUnsubscribeToken(secret: string, token: string): UnsubscribeTarget | null {
  if (token.length > MAX_TOKEN_LENGTH || !token.startsWith(PREFIX)) return null;
  const body = token.slice(PREFIX.length);
  if (!BASE64URL.test(body)) return null;
  const bytes = Buffer.from(body, "base64url");
  // Spare low bits of the last character are ignored by the decoder: refuse any other spelling.
  if (bytes.length <= IV_BYTES + TAG_BYTES || bytes.toString("base64url") !== body) return null;
  try {
    const decipher = createDecipheriv("aes-256-gcm", keyOf(secret), bytes.subarray(0, IV_BYTES));
    decipher.setAuthTag(bytes.subarray(bytes.length - TAG_BYTES));
    const plain = Buffer.concat([
      decipher.update(bytes.subarray(IV_BYTES, bytes.length - TAG_BYTES)),
      decipher.final(),
    ]).toString("utf8");
    const read = content.safeParse(JSON.parse(plain));
    return read.success ? { businessId: read.data.b, email: read.data.e } : null;
  } catch {
    return null;
  }
}
