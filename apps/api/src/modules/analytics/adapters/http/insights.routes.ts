// HTTP side of monthly insights (spec 2026-12-14-2035-monthly-insights).
import { getMonthInsights as getMonthInsightsRoute } from "@jovi/shared";
import type { Hono } from "hono";
import { AppError, notFound } from "../../../../platform/errors";
import { type AppEnv, assertMember, mountRoute } from "../../../../platform/http";
import type { getMonthInsights } from "../../application/get-month-insights";

export interface InsightsRouteDeps {
  getMonthInsights: ReturnType<typeof getMonthInsights>;
}

export function mountInsightsRoutes(app: Hono<AppEnv>, deps: InsightsRouteDeps) {
  mountRoute(app, getMonthInsightsRoute, async ({ caller, query }) => {
    // Any member reads their own numbers; the database widens to the business by analytics.view_all.
    assertMember(caller, query.businessId);
    try {
      return await deps.getMonthInsights(caller.userId, query.businessId, query.month ?? null);
    } catch (error) {
      // The database's live check said "not a member" (removed since the token): same as the API's.
      if (error instanceof AppError && error.code === "permission_denied") {
        throw notFound("not_found", "Not found");
      }
      throw error;
    }
  });
}
