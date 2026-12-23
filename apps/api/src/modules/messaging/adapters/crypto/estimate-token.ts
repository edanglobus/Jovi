// The token in estimate links (B333): a sealed token (sealed-token.ts) of
// {k: "estimate", b: businessId, e: estimateId}, with its own key, so it never opens as a receipt or
// unsubscribe token or the other way round. It names one version, whose price never changes. Always
// the same for one version: a retried email sends the same body. No time in it: when the link stops
// working lives in the DB function only (messaging.estimate_page).
// Spec: agent-os/specs/2026-12-23-1332-estimate-approve-page
import { z } from "zod";
import { openSealed, seal, stableIv } from "../../../../platform/sealed-token";
import type { EstimateTarget } from "../../application/estimate-page";

const KEY = "jovi-estimate-link-v1";
const IV_KEY = "jovi-estimate-link-iv-v1";

const content = z.object({ k: z.literal("estimate"), b: z.uuid(), e: z.uuid() });

export function makeEstimateToken(secret: string, businessId: string, estimateId: string): string {
  const plain = JSON.stringify({ k: "estimate", b: businessId, e: estimateId });
  return seal(KEY, secret, plain, stableIv(IV_KEY, secret, plain));
}

/** The business and version, or null for any token we did not make. Never throws. */
export function readEstimateToken(secret: string, token: string): EstimateTarget | null {
  const read = content.safeParse(openSealed(KEY, secret, token));
  return read.success ? { businessId: read.data.b, estimateId: read.data.e } : null;
}
