// HTTP side of a job's history (spec 2026-12-28-1400-servlex-look, B901).
import { getJobHistory as getJobHistoryRoute } from "@jovi/shared";
import type { Hono } from "hono";
import { notFound } from "../../../../platform/errors";
import { type AppEnv, assertCan, mountRoute } from "../../../../platform/http";
import type { getJobHistory } from "../../application/get-job-history";

export interface JobHistoryRouteDeps {
  getJobHistory: ReturnType<typeof getJobHistory>;
}

export function mountJobHistoryRoutes(app: Hono<AppEnv>, deps: JobHistoryRouteDeps) {
  mountRoute(app, getJobHistoryRoute, async ({ caller, params, query }) => {
    assertCan(caller, query.businessId, "job.view_all");
    const result = await deps.getJobHistory(caller.userId, query.businessId, params.jobId);
    if (!result.ok) throw notFound("not_found", "Not found");
    return { events: result.value };
  });
}
