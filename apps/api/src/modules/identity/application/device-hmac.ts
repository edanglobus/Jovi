// B262, B281: every log in keeps only the HMAC of the install's device id, never the raw id.
import type { LimitsHmac } from "./ports";

/** The device id's HMAC, or null when the log in sent none (no id, no new device notice). */
export const deviceHmacOf = (hmac: LimitsHmac, deviceId: string | undefined): string | null =>
  deviceId === undefined ? null : hmac("device", deviceId);
