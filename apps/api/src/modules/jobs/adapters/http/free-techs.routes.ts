// HTTP side of who is free for a job's time (spec 2026-12-15-0107-free-techs).
import { getFreeTechs as getFreeTechsRoute } from "@jovi/shared";
import type { Hono } from "hono";
import { notFound } from "../../../../platform/errors";
import { type AppEnv, assertCan, mountRoute } from "../../../../platform/http";
import type { getFreeTechs } from "../../application/get-free-techs";

export interface FreeTechsRouteDeps {
  getFreeTechs: ReturnType<typeof getFreeTechs>;
}

export function mountFreeTechsRoutes(app: Hono<AppEnv>, deps: FreeTechsRouteDeps) {
  mountRoute(app, getFreeTechsRoute, async ({ caller, params, query }) => {
    assertCan(caller, query.businessId, "job.assign");
    const found = await deps.getFreeTechs(caller.userId, query.businessId, params.jobId);
    if (found) return found;
    throw notFound("not_found", "Not found");
  });
}
