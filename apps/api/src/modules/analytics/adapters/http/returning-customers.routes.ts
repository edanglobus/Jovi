// HTTP side of customers who come back (spec 2026-12-23-0007-returning-customers-api). As the owner's
// Insights: the database's 42501 means "no longer allowed" (403), "not a member" comes as an outcome.
import {
  getReturningCustomers as getReturningCustomersRoute,
  listCallAgain as listCallAgainRoute,
} from "@jovi/shared";
import type { Hono } from "hono";
import { notFound, validationFailed } from "../../../../platform/errors";
import { type AppEnv, assertCan, mountRoute } from "../../../../platform/http";
import type { getReturningCustomers } from "../../application/get-returning-customers";
import type { listCallAgain } from "../../application/list-call-again";

export interface ReturningCustomersRouteDeps {
  getReturningCustomers: ReturnType<typeof getReturningCustomers>;
  listCallAgain: ReturnType<typeof listCallAgain>;
}

export function mountReturningCustomersRoutes(
  app: Hono<AppEnv>,
  deps: ReturningCustomersRouteDeps,
) {
  mountRoute(app, getReturningCustomersRoute, async ({ caller, query }) => {
    // customer.view is not asked here: without it the database leaves the best customers out.
    assertCan(caller, query.businessId, "analytics.view_all");
    const page = await deps.getReturningCustomers(caller.userId, {
      businessId: query.businessId,
      month: query.month ?? null,
    });
    if (page.ok) return page.value;
    if (page.error === "future_month") {
      throw validationFailed([{ path: "month", message: "This month has not started yet" }]);
    }
    throw notFound("not_found", "Not found");
  });

  mountRoute(app, listCallAgainRoute, async ({ caller, query }) => {
    assertCan(caller, query.businessId, "customer.view");
    assertCan(caller, query.businessId, "analytics.view_all");
    const list = await deps.listCallAgain(caller.userId, query.businessId);
    if (list.ok) return list.value;
    throw notFound("not_found", "Not found");
  });
}
