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
    // The answer is the whole job, so the caller must see every job too (same as the database).
    assertCan(caller, body.businessId, "job.view_all");
    const result = await deps.cancelJob(caller.userId, { ...body, jobId: params.jobId });
    if (result.ok) return result.value;
    switch (result.error) {
      case "illegal_status_change":
        throw conflict(
          "illegal_status_change",
          "This job is already taken or closed. Close a taken job as customer canceled",
        );
      case "not_found":
        throw notFound("not_found", "Not found");
    }
  });
}
