// HTTP side of the saved tax rate for who prices jobs (B597, spec 2026-12-24-0643-phone-estimates).
import { getBusinessTaxRate as getBusinessTaxRateRoute } from "@jovi/shared";
import type { Hono } from "hono";
import { notFound } from "../../../../platform/errors";
import { type AppEnv, assertCan, mountRoute } from "../../../../platform/http";
import type { getBusinessTaxRate } from "../../application/business-details";

export interface BusinessTaxRateRouteDeps {
  getBusinessTaxRate: ReturnType<typeof getBusinessTaxRate>;
}

export function mountBusinessTaxRateRoutes(app: Hono<AppEnv>, deps: BusinessTaxRateRouteDeps) {
  mountRoute(app, getBusinessTaxRateRoute, async ({ caller, params }) => {
    assertCan(caller, params.businessId, "job.close");
    const result = await deps.getBusinessTaxRate(caller.userId, params.businessId);
    if (result.ok) return result.value;
    throw notFound("not_found", "This business was not found");
  });
}
