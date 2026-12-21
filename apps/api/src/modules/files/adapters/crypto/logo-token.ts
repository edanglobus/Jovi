// The token in logo links (B148): a sealed token (platform/sealed-token.ts) of
// {k: "logo", b: businessId, l: logoId} with its own key, so it never opens as a receipt or
// unsubscribe token. Always the same for one logo: a retried email sends the same body. No time
// in it: the route checks live that the logo is still the business's ready one.
// Spec: agent-os/specs/2026-12-21-0730-business-logo
import { z } from "zod";
import { openSealed, seal, stableIv } from "../../../../platform/sealed-token";

const KEY = "jovi-logo-link-v1";
const IV_KEY = "jovi-logo-link-iv-v1";

const content = z.object({ k: z.literal("logo"), b: z.uuid(), l: z.uuid() });

export interface LogoTokenTarget {
  businessId: string;
  logoId: string;
}

export function makeLogoToken(secret: string, businessId: string, logoId: string): string {
  const plain = JSON.stringify({ k: "logo", b: businessId, l: logoId });
  return seal(KEY, secret, plain, stableIv(IV_KEY, secret, plain));
}

/** The business and logo, or null for any token we did not make. Never throws. */
export function readLogoToken(secret: string, token: string): LogoTokenTarget | null {
  const read = content.safeParse(openSealed(KEY, secret, token));
  return read.success ? { businessId: read.data.b, logoId: read.data.l } : null;
}
