// HTTP side of the tech's "My schedule" (spec 2026-12-15-0025-my-schedule).
import { getMySchedule as getMyScheduleRoute } from "@jovi/shared";
import type { Hono } from "hono";
import { type AppEnv, mountRoute } from "../../../../platform/http";
import type { getMySchedule } from "../../application/get-my-schedule";

export interface MyScheduleRouteDeps {
  getMySchedule: ReturnType<typeof getMySchedule>;
}

export function mountMyScheduleRoutes(app: Hono<AppEnv>, deps: MyScheduleRouteDeps) {
  // No business check here: the database keeps only businesses where the caller works jobs now.
  mountRoute(app, getMyScheduleRoute, async ({ caller, query }) => {
    return deps.getMySchedule(caller.userId, query.from, query.days);
  });
}
