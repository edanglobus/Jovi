// HTTP side of the owner's job detail (spec 2026-12-18-2000-web-job-detail, B157).
import { getJobDetail as getJobDetailRoute } from "@jovi/shared";
import type { Hono } from "hono";
import { notFound } from "../../../../platform/errors";
import { type AppEnv, assertCan, mountRoute } from "../../../../platform/http";
import type { getJobDetail } from "../../application/get-job-detail";

export interface JobDetailRouteDeps {
  getJobDetail: ReturnType<typeof getJobDetail>;
}

export function mountJobDetailRoutes(app: Hono<AppEnv>, deps: JobDetailRouteDeps) {
  mountRoute(app, getJobDetailRoute, async ({ caller, params, query }) => {
    assertCan(caller, query.businessId, "job.view_all");
    const result = await deps.getJobDetail(caller.userId, query.businessId, params.jobId);
    if (result.ok) return { job: result.value };
    throw notFound("not_found", "Not found");
  });
}
