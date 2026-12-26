// The token in receipt links (B126): a sealed token (sealed-token.ts) of
// {k: "receipt", b: businessId, j: jobId, i: inbox}, with its own key, so it never opens as an unsubscribe
// token or the other way round. Always the same for one job and address: a retried email sends the same
// body. i is the hash of the address it was mailed to (B717): the DB closes the link once the customer's saved
// email is another one. Links mailed before B717 have none. No table: the page reads live rows. Expiry lives in the DB function only
// (messaging.receipt_page, 7 days, fails closed): the token has no time in it.
// Spec: agent-os/specs/2026-12-19-0135-receipt-email
import { z } from "zod";
import { openSealed, seal, stableIv } from "../../../../platform/sealed-token";

const KEY = "jovi-receipt-link-v1";
const IV_KEY = "jovi-receipt-link-iv-v1";

const content = z.object({
  k: z.literal("receipt"),
  b: z.uuid(),
  j: z.uuid(),
  i: z
    .string()
    .regex(/^[0-9a-f]{64}$/)
    .optional(),
});

export interface ReceiptTarget {
  businessId: string;
  jobId: string;
  inbox?: string | undefined;
}

export function makeReceiptToken(
  secret: string,
  businessId: string,
  jobId: string,
  inbox?: string,
): string {
  const plain = JSON.stringify({ k: "receipt", b: businessId, j: jobId, i: inbox });
  return seal(KEY, secret, plain, stableIv(IV_KEY, secret, plain));
}

/** The business, job and address hash, or null for any token we did not make. Never throws. */
export function readReceiptToken(secret: string, token: string): ReceiptTarget | null {
  const read = content.safeParse(openSealed(KEY, secret, token));
  if (!read.success) return null;
  return { businessId: read.data.b, jobId: read.data.j, inbox: read.data.i };
}
