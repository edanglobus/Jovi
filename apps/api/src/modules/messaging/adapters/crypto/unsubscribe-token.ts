// The opaque token in email unsubscribe links (B125): "v1." + base64url(iv | ciphertext | tag),
// AES-256-GCM of {b: businessId, e: email}. Encrypted so no address shows in any URL; the GCM
// tag signs it, so a changed token reads as null. No expiry: CAN-SPAM wants old links to work.
// Spec: agent-os/specs/2026-12-15-1950-email-unsubscribe
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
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

export function makeUnsubscribeToken(secret: string, businessId: string, email: string): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", keyOf(secret), iv);
  const plain = JSON.stringify({ b: businessId, e: normalEmail(email) });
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
