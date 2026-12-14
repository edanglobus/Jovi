// HTTP side of job statuses (spec 2026-12-14-0300-job-status).
import { moveJobStatus as moveJobStatusRoute } from "@jovi/shared";
import type { Hono } from "hono";
import { conflict, notFound, permissionDenied } from "../../../../platform/errors";
import { type AppEnv, assertCan, mountRoute } from "../../../../platform/http";
import type { moveStatus } from "../../application/move-status";

export interface JobStatusRouteDeps {
  moveStatus: ReturnType<typeof moveStatus>;
}

export function mountJobStatusRoutes(app: Hono<AppEnv>, deps: JobStatusRouteDeps) {
  mountRoute(app, moveJobStatusRoute, async ({ caller, params, body }) => {
    assertCan(caller, body.businessId, "job.update_status");
    const result = await deps.moveStatus(caller.userId, { ...body, jobId: params.jobId });
    if (result.ok) return result.value;
    switch (result.error.code) {
      case "illegal_status_change":
        throw conflict(
          "illegal_status_change",
          "This job can't move to that status from where it is now",
        );
      case "not_yours":
        // Only the person doing the job moves it (spec decision).
        throw permissionDenied();
      case "not_found":
        throw notFound("not_found", "Not found");
    }
  });
}
