// HTTP side of the owner's Insights (spec 2026-12-23-0004-owner-insights-api). Owner-level like tech
// pay: the database's 42501 means "no longer allowed" (403), "not a member" comes back as an outcome.
import { getOwnerInsights as getOwnerInsightsRoute } from "@jovi/shared";
import type { Hono } from "hono";
import { notFound, validationFailed } from "../../../../platform/errors";
import { type AppEnv, assertCan, mountRoute } from "../../../../platform/http";
import type { getOwnerInsights } from "../../application/get-owner-insights";

export interface OwnerInsightsRouteDeps {
  getOwnerInsights: ReturnType<typeof getOwnerInsights>;
}

export function mountOwnerInsightsRoutes(app: Hono<AppEnv>, deps: OwnerInsightsRouteDeps) {
  mountRoute(app, getOwnerInsightsRoute, async ({ caller, query }) => {
    // analytics.view_all here and live in the database.
    assertCan(caller, query.businessId, "analytics.view_all");
    const insights = await deps.getOwnerInsights(caller.userId, {
      businessId: query.businessId,
      month: query.month ?? null,
      techId: query.techId ?? null,
    });
    if (insights.ok) return insights.value;
    if (insights.error === "future_month") {
      throw validationFailed([{ path: "month", message: "This month has not started yet" }]);
    }
    throw notFound("not_found", "Not found");
  });
}
