// HTTP side of the tech's canceled job view (spec 2026-12-19-0201-tech-canceled-job).
import { getCanceledJob as getCanceledJobRoute } from "@jovi/shared";
import type { Hono } from "hono";
import { notFound } from "../../../../platform/errors";
import { type AppEnv, assertCan, mountRoute } from "../../../../platform/http";
import type { getCanceledJob } from "../../application/get-canceled-job";

export interface CanceledJobRouteDeps {
  getCanceledJob: ReturnType<typeof getCanceledJob>;
}

export function mountCanceledJobRoutes(app: Hono<AppEnv>, deps: CanceledJobRouteDeps) {
  mountRoute(app, getCanceledJobRoute, async ({ caller, params, query }) => {
    assertCan(caller, query.businessId, "job.update_status");
    const result = await deps.getCanceledJob(caller.userId, query.businessId, params.jobId);
    if (result.ok) return { canceledJob: result.value };
    throw notFound("not_found", "Not found");
  });
}
