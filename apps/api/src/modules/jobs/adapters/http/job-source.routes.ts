// HTTP side of a job's source (spec 2027-01-02-1030-source-after-close).
import { setJobSource as setJobSourceRoute } from "@jovi/shared";
import type { Hono } from "hono";
import { notFound } from "../../../../platform/errors";
import { type AppEnv, assertCan, mountRoute } from "../../../../platform/http";
import type { setJobSource } from "../../application/set-job-source";

export interface JobSourceRouteDeps {
  setJobSource: ReturnType<typeof setJobSource>;
}

export function mountJobSourceRoutes(app: Hono<AppEnv>, deps: JobSourceRouteDeps) {
  mountRoute(app, setJobSourceRoute, async ({ caller, params, body }) => {
    assertCan(caller, body.businessId, "job.close");
    const saved = await deps.setJobSource(caller.userId, { ...body, jobId: params.jobId });
    if (!saved.ok) throw notFound("not_found", "Not found");
  });
}
