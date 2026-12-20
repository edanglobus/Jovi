// HTTP side of monthly insights (spec 2026-12-14-2035-monthly-insights), monthly breakdowns
// (spec 2026-12-15-1125-month-breakdowns) and the month by area (spec 2026-12-19-0105-month-by-area).
import {
  getMonthBreakdowns as getMonthBreakdownsRoute,
  getMonthByArea as getMonthByAreaRoute,
  getMonthInsights as getMonthInsightsRoute,
} from "@jovi/shared";
import type { Hono } from "hono";
import { AppError, notFound } from "../../../../platform/errors";
import { type AppEnv, assertMember, mountRoute } from "../../../../platform/http";
import type { getMonthBreakdowns } from "../../application/get-month-breakdowns";
import type { getMonthByArea } from "../../application/get-month-by-area";
import type { getMonthInsights } from "../../application/get-month-insights";

export interface InsightsRouteDeps {
  getMonthInsights: ReturnType<typeof getMonthInsights>;
  getMonthBreakdowns: ReturnType<typeof getMonthBreakdowns>;
  getMonthByArea: ReturnType<typeof getMonthByArea>;
}

/** The database's live check said "not a member" (removed since the token): same as the API's. */
async function notMemberIsNotFound<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof AppError && error.code === "permission_denied") {
      throw notFound("not_found", "Not found");
    }
    throw error;
  }
}

export function mountInsightsRoutes(app: Hono<AppEnv>, deps: InsightsRouteDeps) {
  mountRoute(app, getMonthInsightsRoute, async ({ caller, query }) => {
    // Any member reads their own numbers; the database widens to the business by analytics.view_all.
    assertMember(caller, query.businessId);
    return notMemberIsNotFound(() =>
      deps.getMonthInsights(caller.userId, query.businessId, query.month ?? null),
    );
  });

  mountRoute(app, getMonthBreakdownsRoute, async ({ caller, query }) => {
    // As getMonthInsights: any member reads their own; analytics.view_all widens it, live.
    assertMember(caller, query.businessId);
    return notMemberIsNotFound(() =>
      deps.getMonthBreakdowns(caller.userId, query.businessId, query.month ?? null),
    );
  });

  mountRoute(app, getMonthByAreaRoute, async ({ caller, query }) => {
    // As getMonthBreakdowns: any member reads their own; analytics.view_all widens it, live.
    assertMember(caller, query.businessId);
    return notMemberIsNotFound(() =>
      deps.getMonthByArea(caller.userId, query.businessId, query.month ?? null),
    );
  });
}
