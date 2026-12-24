// HTTP side of business details (spec 2026-12-14-2350-business-details).
import {
  getBusinessDetails as getBusinessDetailsRoute,
  updateBusinessDetails as updateBusinessDetailsRoute,
} from "@jovi/shared";
import type { Hono } from "hono";
import { notFound, validationFailed } from "../../../../platform/errors";
import { type AppEnv, assertCan, mountRoute } from "../../../../platform/http";
import type { getBusinessDetails, updateBusinessDetails } from "../../application/business-details";

export interface BusinessDetailsRouteDeps {
  getBusinessDetails: ReturnType<typeof getBusinessDetails>;
  updateBusinessDetails: ReturnType<typeof updateBusinessDetails>;
}

// Intl knew a time zone Postgres doesn't ("america/chicago"): still the caller's input.
const refused = {
  unknown_time_zone: { path: "timeZone", message: "Unknown time zone" },
  invalid_name: { path: "name", message: "Use 1 to 80 characters" },
  invalid_address: { path: "address", message: "Check the address parts" },
  invalid_google_place: { path: "googlePlace", message: "Pick the business again" },
  invalid_tax_rate: { path: "taxBasisPoints", message: "Use 0 to 10000" },
} as const;

// A business removed after the token was made is still in the token: the database says 404.
const removed = () => notFound("not_found", "This business was not found");

export function mountBusinessDetailsRoutes(app: Hono<AppEnv>, deps: BusinessDetailsRouteDeps) {
  mountRoute(app, getBusinessDetailsRoute, async ({ caller, params }) => {
    assertCan(caller, params.businessId, "business.manage");
    const result = await deps.getBusinessDetails(caller.userId, params.businessId);
    if (result.ok) return result.value;
    throw removed();
  });

  mountRoute(app, updateBusinessDetailsRoute, async ({ caller, params, body }) => {
    assertCan(caller, params.businessId, "business.manage");
    const result = await deps.updateBusinessDetails(caller.userId, params.businessId, body);
    if (result.ok) return result.value;
    if (result.error === "not_found") throw removed();
    // The contract checks these first; the database checks again and has the last word.
    throw validationFailed([refused[result.error]]);
  });
}
