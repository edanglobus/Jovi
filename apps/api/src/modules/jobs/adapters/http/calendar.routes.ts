// HTTP side of the owner's calendar (spec 2026-12-14-2030-calendar).
import { getCalendar as getCalendarRoute } from "@jovi/shared";
import type { Hono } from "hono";
import { type AppEnv, assertCan, mountRoute } from "../../../../platform/http";
import type { getCalendar } from "../../application/get-calendar";

export interface CalendarRouteDeps {
  getCalendar: ReturnType<typeof getCalendar>;
}

export function mountCalendarRoutes(app: Hono<AppEnv>, deps: CalendarRouteDeps) {
  mountRoute(app, getCalendarRoute, async ({ caller, query }) => {
    assertCan(caller, query.businessId, "job.view_all");
    return deps.getCalendar(
      caller.userId,
      query.businessId,
      query.from,
      query.days,
      query.includeCanceled === "true",
    );
  });
}
