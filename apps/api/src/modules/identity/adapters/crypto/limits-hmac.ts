// HMACs for the SMS code limits (B42): phone, address and code are never kept raw.
import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import type { LimitsHmac } from "../../application/ports";

/** HMAC-SHA256 in hex, keyed by LIMITS_HMAC_SECRET. The kind keeps a phone and an IP apart. */
export function createLimitsHmac(secret: string): LimitsHmac {
  const hmac = (kind: string, value: string) =>
    createHmac("sha256", secret).update(`${kind}:${value}`).digest("hex");
  return Object.assign(hmac, { same: sameHmac });
}

const sameHmac = (a: string, b: string): boolean =>
  a.length === b.length && timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));

/** 6 random digits from the crypto source, leading zeros kept. */
export const newSmsCode = (): string => String(randomInt(0, 1_000_000)).padStart(6, "0");
