// HTTP side of cancel before taken (spec 2026-12-14-1420-owner-cancel-job).
import { cancelJob as cancelJobRoute } from "@jovi/shared";
import type { Hono } from "hono";
import { conflict, notFound } from "../../../../platform/errors";
import { type AppEnv, assertCan, mountRoute } from "../../../../platform/http";
import type { cancelJob } from "../../application/cancel-job";

export interface JobCancelRouteDeps {
  cancelJob: ReturnType<typeof cancelJob>;
}

export function mountJobCancelRoutes(app: Hono<AppEnv>, deps: JobCancelRouteDeps) {
  mountRoute(app, cancelJobRoute, async ({ caller, params, body }) => {
    assertCan(caller, body.businessId, "job.cancel");
    const result = await deps.cancelJob(caller.userId, { ...body, jobId: params.jobId });
    if (result.ok) return result.value;
    switch (result.error) {
      case "illegal_status_change":
        throw conflict(
          "illegal_status_change",
          "Only a job no one has taken is canceled here. Close a taken job as customer canceled",
        );
      case "not_found":
        throw notFound("not_found", "Not found");
    }
  });
}
