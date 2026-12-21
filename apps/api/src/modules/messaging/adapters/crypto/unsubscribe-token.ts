// The opaque token in email unsubscribe links (B125): a sealed token (sealed-token.ts) of
// {b: businessId, e: email}. Encrypted so no address shows in any URL. No expiry: CAN-SPAM wants
// old links to work.
// Spec: agent-os/specs/2026-12-15-1950-email-unsubscribe
import { z } from "zod";
import { openSealed, randomIv, seal, stableIv } from "../../../../platform/sealed-token";

// Labels of the first release: changing them breaks every link already sent.
const KEY = "jovi-email-link-v1";
const IV_KEY = "jovi-email-link-iv-v1";

const content = z.object({ b: z.uuid(), e: z.string().min(1) });

export interface UnsubscribeTarget {
  businessId: string;
  email: string;
}

/** Lower case and trimmed, the way B124 saves a customer email. */
export const normalEmail = (email: string) => email.trim().toLowerCase();

const plainOf = (businessId: string, email: string) =>
  JSON.stringify({ b: businessId, e: normalEmail(email) });

export function makeUnsubscribeToken(secret: string, businessId: string, email: string): string {
  return seal(KEY, secret, plainOf(businessId, email), randomIv());
}

/** The same token every time for one business and address (a retried email, B128). */
export function makeStableUnsubscribeToken(
  secret: string,
  businessId: string,
  email: string,
): string {
  const plain = plainOf(businessId, email);
  return seal(KEY, secret, plain, stableIv(IV_KEY, secret, plain));
}

/** The business and address, or null for any token we did not make. Never throws. */
export function readUnsubscribeToken(secret: string, token: string): UnsubscribeTarget | null {
  const read = content.safeParse(openSealed(KEY, secret, token));
  return read.success ? { businessId: read.data.b, email: read.data.e } : null;
}
