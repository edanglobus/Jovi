// HTTP side of the tech's work view (spec 2026-12-14-1520-tech-job-screens).
import { getJobWork as getJobWorkRoute } from "@jovi/shared";
import type { Hono } from "hono";
import { notFound } from "../../../../platform/errors";
import { type AppEnv, assertCan, mountRoute } from "../../../../platform/http";
import type { getWork } from "../../application/get-work";

export interface JobWorkRouteDeps {
  getWork: ReturnType<typeof getWork>;
}

export function mountJobWorkRoutes(app: Hono<AppEnv>, deps: JobWorkRouteDeps) {
  mountRoute(app, getJobWorkRoute, async ({ caller, params, query }) => {
    assertCan(caller, query.businessId, "job.update_status");
    const result = await deps.getWork(caller.userId, query.businessId, params.jobId);
    if (result.ok) return result.value;
    throw notFound("not_found", "Not found");
  });
}
