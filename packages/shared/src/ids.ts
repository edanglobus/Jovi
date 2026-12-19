// New record ids are UUIDv7 (RFC 9562 5.7, B184): 48-bit Unix ms, version 7, variant 10, the
// rest random. They sort by the time they were made, so new rows land at the end of the index.
// Spec: agent-os/specs/2026-12-19-1030-uuidv7-ids

/** n random bytes. On the phone: expo-crypto's `getRandomBytes` (React Native has no crypto). */
export type RandomBytes = (n: number) => Uint8Array;

export interface UuidV7Deps {
  /** ms since 1970; default `Date.now`. */
  now?: () => number;
  randomBytes?: RandomBytes;
}

const MAX_MS = 2 ** 48 - 1;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const UUID_V7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

// The lib is ES only (no DOM or Node types), so the global crypto is read by shape.
const globalRandomBytes: RandomBytes = (n) => {
  const crypto = (
    globalThis as { crypto?: { getRandomValues?<T extends Uint8Array>(array: T): T } }
  ).crypto;
  // Never Math.random: a guessable id is worse than no id.
  if (!crypto?.getRandomValues) throw new Error("uuidv7 needs random bytes: no global crypto");
  return crypto.getRandomValues(new Uint8Array(n));
};

/** A new UUIDv7. Ids made in the same ms are ordered by their random part only. */
export function uuidv7(deps: UuidV7Deps = {}): string {
  const now = deps.now ?? Date.now;
  const bytes = (deps.randomBytes ?? globalRandomBytes)(16).slice(0, 16);
  // A short read or a bad clock would give a wrong id with no sign of it, so stop here.
  if (bytes.length < 16) throw new Error("uuidv7 needs 16 random bytes");
  let ms = now();
  if (!Number.isSafeInteger(ms) || ms < 0 || ms > MAX_MS) {
    throw new Error("uuidv7 needs a whole number of ms in 0..2^48-1");
  }
  for (let i = 5; i >= 0; i--) {
    bytes[i] = ms % 256;
    ms = Math.floor(ms / 256);
  }
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x70;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** True for any 8-4-4-4-12 hex uuid, any version, any case (B292). */
export function isUuid(value: string): boolean {
  return UUID.test(value);
}

/** True only for an 8-4-4-4-12 uuid (any case) with version 7 and variant 10. */
export function isUuidV7(value: string): boolean {
  return UUID_V7.test(value);
}
