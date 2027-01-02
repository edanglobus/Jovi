// The features that cost us money (B677). Same keys as the rows of `billing.features`; a test in
// apps/api keeps them equal. Spec: agent-os/specs/2026-12-25-2350-paid-features
import { z } from "zod";
import type { RouteError } from "./contract/route";

export const paidFeatures = ["address_search", "texts", "emails", "photos"] as const;

export type PaidFeature = (typeof paidFeatures)[number];

export const paidFeatureSchema = z.enum(paidFeatures);

/** For the `errors` of a route that is only for a paid feature. */
export const featureOffError = {
  status: 403,
  code: "feature_off",
  when: "The business doesn't have this feature. No vendor was called",
} as const satisfies RouteError;

/** Address search is on, but its limit is reached or it is paused: one code, so that no answer tells
 * which (B678). */
export const addressSearchOffError = {
  status: 503,
  code: "address_search_off",
  when: "Address search is off for now. No vendor was called. Type the address; it can be sent as typed",
} as const satisfies RouteError;

/** Why an address search has no rows: search is off, it failed, or nothing fits (B1005). */
export type AddressTrouble = "off" | "failed" | "none";

/** What the address field says after a refused search. A plan without address search says nothing (B678). */
export const addressTroubleOf = (code: string | null): AddressTrouble | null => {
  if (code === featureOffError.code) return null;
  return code === addressSearchOffError.code ? "off" : "failed";
};

/** The one rule of both apps: show a paid feature only when its key is in the list from the API.
 * Not loaded, or a business that is not in the list: hidden. */
export const hasFeature = (
  businesses: readonly { id: string; features?: readonly PaidFeature[] }[] | undefined,
  businessId: string,
  feature: PaidFeature,
): boolean =>
  businesses?.find((business) => business.id === businessId)?.features?.includes(feature) ?? false;
