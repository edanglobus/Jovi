// The token in estimate links (B333): a sealed token (sealed-token.ts) of
// {k: "estimate", b: businessId, e: estimateId, i: inbox}, with its own key, so it never opens as a
// receipt or unsubscribe token or the other way round. It names one version, whose price never
// changes. Always the same for one version and address: a retried email sends the same body. No time
// in it: when the link stops working lives in the DB function only (messaging.estimate_page).
// i is the hash of the address it was mailed to (B533): the DB closes the link once the customer's
// saved email is another one. Links mailed before B533 have none.
// Spec: agent-os/specs/2026-12-23-1332-estimate-approve-page and 2026-12-23-2046-estimate-link-email
import { z } from "zod";
import { openSealed, seal, stableIv } from "../../../../platform/sealed-token";
import type { EstimateTarget } from "../../application/estimate-page";

const KEY = "jovi-estimate-link-v1";
const IV_KEY = "jovi-estimate-link-iv-v1";

const content = z.object({
  k: z.literal("estimate"),
  b: z.uuid(),
  e: z.uuid(),
  i: z
    .string()
    .regex(/^[0-9a-f]{64}$/)
    .optional(),
});

export function makeEstimateToken(
  secret: string,
  businessId: string,
  estimateId: string,
  inbox?: string,
): string {
  const plain = JSON.stringify({ k: "estimate", b: businessId, e: estimateId, i: inbox });
  return seal(KEY, secret, plain, stableIv(IV_KEY, secret, plain));
}

/** The business, version and address hash, or null for any token we did not make. Never throws. */
export function readEstimateToken(secret: string, token: string): EstimateTarget | null {
  const read = content.safeParse(openSealed(KEY, secret, token));
  if (!read.success) return null;
  return { businessId: read.data.b, estimateId: read.data.e, inbox: read.data.i };
}
