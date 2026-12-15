// HTTP side of the business time zone for every member (spec 2026-12-15-1150-business-time-zone).
import { getBusinessTimeZone as getBusinessTimeZoneRoute } from "@jovi/shared";
import type { Hono } from "hono";
import { notFound } from "../../../../platform/errors";
import { type AppEnv, assertMember, mountRoute } from "../../../../platform/http";
import type { getBusinessTimeZone } from "../../application/business-details";

export interface BusinessTimeZoneRouteDeps {
  getBusinessTimeZone: ReturnType<typeof getBusinessTimeZone>;
}

export function mountBusinessTimeZoneRoutes(app: Hono<AppEnv>, deps: BusinessTimeZoneRouteDeps) {
  // The token answers another business before the database; the database then checks a member
  // disabled or a business removed after the token was made.
  mountRoute(app, getBusinessTimeZoneRoute, async ({ caller, params }) => {
    assertMember(caller, params.businessId);
    const result = await deps.getBusinessTimeZone(caller.userId, params.businessId);
    if (result.ok) return result.value;
    throw notFound("not_found", "This business was not found");
  });
}
