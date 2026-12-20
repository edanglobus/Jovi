// Emailed codes (B132): 6 digits from the crypto source, like the SMS code. Only its keyed HMAC
// is stored (limits-hmac.ts); the email port is the one place that sees it.
import { randomInt } from "node:crypto";

/** 6 random digits, leading zeros kept. */
export const newEmailCode = (): string => String(randomInt(0, 1_000_000)).padStart(6, "0");
