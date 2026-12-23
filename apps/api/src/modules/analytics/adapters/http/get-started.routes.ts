// HTTP side of the get started checklist (spec 2026-12-22-1329-get-started).
import {
  confirmGetStartedSetup as confirmGetStartedSetupRoute,
  getGetStarted as getGetStartedRoute,
  hideGetStarted as hideGetStartedRoute,
} from "@jovi/shared";
import type { Hono } from "hono";
import { notFound } from "../../../../platform/errors";
import { type AppEnv, assertCan, mountRoute } from "../../../../platform/http";
import type {
  confirmGetStartedSetup,
  getGetStarted,
  hideGetStarted,
} from "../../application/get-started";

export interface GetStartedRouteDeps {
  getGetStarted: ReturnType<typeof getGetStarted>;
  hideGetStarted: ReturnType<typeof hideGetStarted>;
  confirmGetStartedSetup: ReturnType<typeof confirmGetStartedSetup>;
}

export function mountGetStartedRoutes(app: Hono<AppEnv>, deps: GetStartedRouteDeps) {
  mountRoute(app, getGetStartedRoute, async ({ caller, query }) => {
    // The token is checked first; the database checks again live (42501: 403).
    assertCan(caller, query.businessId, "business.manage");
    const found = await deps.getGetStarted(caller.userId, query.businessId, query.steps);
    if (found === null) throw notFound("not_found", "Not found");
    return found;
  });

  mountRoute(app, hideGetStartedRoute, async ({ caller, body }) => {
    assertCan(caller, body.businessId, "business.manage");
    const found = await deps.hideGetStarted(caller.userId, body.businessId);
    if (found === null) throw notFound("not_found", "Not found");
    return found;
  });

  mountRoute(app, confirmGetStartedSetupRoute, async ({ caller, body }) => {
    assertCan(caller, body.businessId, "business.manage");
    const found = await deps.confirmGetStartedSetup(caller.userId, body.businessId);
    if (found === null) throw notFound("not_found", "Not found");
    return found;
  });
}
