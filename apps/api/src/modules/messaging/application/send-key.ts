import { createHash } from "node:crypto";

/**
 * The idempotency key of one email to one address: the same for a retry, another once the address is,
 * or the provider would drop it under the first key. `inbox` is the address or its hash. Its own
 * digest, not a piece of the address's hash, which can be guessed back.
 */
export const sendKey = (kind: string, id: string, inbox: string) =>
  `${kind}-${id}-${createHash("sha256").update(`${id} ${inbox}`).digest("hex").slice(0, 16)}`;
