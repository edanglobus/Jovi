// HTTP side of money to act on (spec 2026-12-24-0530-insights-to-act-on). As the owner's Insights:
// the database's 42501 means "no longer allowed" (403), "not a member" comes as an outcome.
import { getMoneyToActOn as getMoneyToActOnRoute } from "@jovi/shared";
import type { Hono } from "hono";
import { notFound } from "../../../../platform/errors";
import { type AppEnv, assertCan, mountRoute } from "../../../../platform/http";
import type { getMoneyToActOn } from "../../application/get-money-to-act-on";

export interface MoneyToActOnRouteDeps {
  getMoneyToActOn: ReturnType<typeof getMoneyToActOn>;
}

export function mountMoneyToActOnRoutes(app: Hono<AppEnv>, deps: MoneyToActOnRouteDeps) {
  mountRoute(app, getMoneyToActOnRoute, async ({ caller, query }) => {
    assertCan(caller, query.businessId, "analytics.view_all");
    const money = await deps.getMoneyToActOn(caller.userId, query.businessId);
    if (money.ok) return money.value;
    throw notFound("not_found", "Not found");
  });
}
