// HTTP side of a tech's own month and week (spec 2026-12-23-0031-tech-pay-days). The database takes
// the tech from the caller; its 42501 means "no longer allowed" (403), "not a member" is an outcome.
import { getOwnMonth as getOwnMonthRoute, getOwnWeek as getOwnWeekRoute } from "@jovi/shared";
import type { Hono } from "hono";
import { notFound, validationFailed } from "../../../../platform/errors";
import { type AppEnv, assertCan, type Caller, mountRoute } from "../../../../platform/http";
import type { getOwnMonth } from "../../application/get-own-month";
import type { getOwnWeek } from "../../application/get-own-week";

export interface OwnPayRouteDeps {
  getOwnMonth: ReturnType<typeof getOwnMonth>;
  getOwnWeek: ReturnType<typeof getOwnWeek>;
}

const noSuchPay = () => notFound("not_found", "Not found");

/** Asking for another person's pay is a clear 404, never a silent answer about yourself. */
function assertOwnPay(caller: Caller, techId: string | undefined) {
  // The contract also takes a uuid in upper case.
  if (techId !== undefined && techId.toLowerCase() !== caller.userId) throw noSuchPay();
}

export function mountOwnPayRoutes(app: Hono<AppEnv>, deps: OwnPayRouteDeps) {
  mountRoute(app, getOwnMonthRoute, async ({ caller, query }) => {
    assertCan(caller, query.businessId, "balance.view_own");
    assertOwnPay(caller, query.techId);
    const month = await deps.getOwnMonth(caller.userId, {
      businessId: query.businessId,
      month: query.month ?? null,
    });
    if (month.ok) return month.value;
    if (month.error === "future_month") {
      throw validationFailed([{ path: "month", message: "This month has not started yet" }]);
    }
    throw noSuchPay();
  });

  mountRoute(app, getOwnWeekRoute, async ({ caller, query }) => {
    assertCan(caller, query.businessId, "balance.view_own");
    assertOwnPay(caller, query.techId);
    const week = await deps.getOwnWeek(caller.userId, {
      businessId: query.businessId,
      day: query.day ?? null,
    });
    if (week.ok) return week.value;
    if (week.error === "future_week") {
      throw validationFailed([{ path: "day", message: "This week has not started yet" }]);
    }
    throw noSuchPay();
  });
}
