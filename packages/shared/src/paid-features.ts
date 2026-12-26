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
