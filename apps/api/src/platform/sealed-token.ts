// The sealed link tokens in customer emails and their links (B125 unsubscribe, B126 receipt,
// B148 logo): "v1." + base64url(iv | ciphertext | tag), AES-256-GCM. Each kind derives its own key
// from the one secret, so a token of one kind never opens as another. The GCM tag signs it: a
// changed token opens as null. In platform so every module that makes such a link can use it.
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from "node:crypto";

const PREFIX = "v1.";
const IV_BYTES = 12;
const TAG_BYTES = 16;
const MAX_TOKEN_LENGTH = 700;
const BASE64URL = /^[A-Za-z0-9_-]+$/;

const keyOf = (label: string, secret: string) =>
  createHash("sha256").update(`${label}:${secret}`).digest();

/** A new random iv each time. */
export const randomIv = () => randomBytes(IV_BYTES);

/**
 * The same iv for the same content: for a link in an email sent with an idempotency key, where
 * a retry must send the same body (B128). It repeats only with the same content (no GCM nonce
 * reuse).
 */
export const stableIv = (label: string, secret: string, plain: string) =>
  createHmac("sha256", `${label}:${secret}`).update(plain).digest().subarray(0, IV_BYTES);

export function seal(keyLabel: string, secret: string, plain: string, iv: Buffer): string {
  const cipher = createCipheriv("aes-256-gcm", keyOf(keyLabel, secret), iv);
  const sealed = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return PREFIX + Buffer.concat([iv, sealed, cipher.getAuthTag()]).toString("base64url");
}

/** The sealed JSON, or null for any token we did not make with this key. Never throws. */
export function openSealed(keyLabel: string, secret: string, token: string): unknown {
  if (token.length > MAX_TOKEN_LENGTH || !token.startsWith(PREFIX)) return null;
  const body = token.slice(PREFIX.length);
  if (!BASE64URL.test(body)) return null;
  const bytes = Buffer.from(body, "base64url");
  // Spare low bits of the last character are ignored by the decoder: refuse any other spelling.
  if (bytes.length <= IV_BYTES + TAG_BYTES || bytes.toString("base64url") !== body) return null;
  try {
    const decipher = createDecipheriv(
      "aes-256-gcm",
      keyOf(keyLabel, secret),
      bytes.subarray(0, IV_BYTES),
    );
    decipher.setAuthTag(bytes.subarray(bytes.length - TAG_BYTES));
    const plain = Buffer.concat([
      decipher.update(bytes.subarray(IV_BYTES, bytes.length - TAG_BYTES)),
      decipher.final(),
    ]).toString("utf8");
    return JSON.parse(plain);
  } catch {
    return null;
  }
}
