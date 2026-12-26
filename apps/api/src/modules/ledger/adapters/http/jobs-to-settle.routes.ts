// HTTP side of jobs to settle (spec 2026-12-25-2330-jobs-to-settle).
import { getJobsToSettle, MAX_SETTLE_GROUP_JOBS } from "@jovi/shared";
import type { Hono } from "hono";
import { notFound } from "../../../../platform/errors";
import { type AppEnv, assertCan, mountRoute } from "../../../../platform/http";
import type { JobsToSettleRepo } from "../../application/ports";

export interface JobsToSettleRouteDeps {
  jobsToSettle: JobsToSettleRepo;
}

export function mountJobsToSettleRoutes(app: Hono<AppEnv>, deps: JobsToSettleRouteDeps) {
  mountRoute(app, getJobsToSettle, async ({ caller, query }) => {
    assertCan(caller, query.businessId, "balance.view_all");
    const result = await deps.jobsToSettle.list(
      caller.userId,
      query.businessId,
      MAX_SETTLE_GROUP_JOBS,
    );
    if (result.outcome === "not_found") throw notFound("not_found", "Not found");
    return result.list;
  });
}
