// HTTP side of pull back, Undo on "Job sent" (spec 2026-12-18-1600-undo-job-sent).
import { pullBackJob as pullBackJobRoute } from "@jovi/shared";
import type { Hono } from "hono";
import { conflict, notFound } from "../../../../platform/errors";
import { type AppEnv, assertCan, mountRoute } from "../../../../platform/http";
import type { PullBackError, pullBackJob } from "../../application/pull-back";

export interface PullBackRouteDeps {
  pullBackJob: ReturnType<typeof pullBackJob>;
}

function toHttpError(error: PullBackError): Error {
  switch (error.code) {
    case "not_found":
      return notFound("not_found", "Not found");
    case "illegal_status_change":
      return conflict(
        "illegal_status_change",
        "This job can't be pulled back now. It is already arrived, done or canceled",
      );
  }
}

export function mountPullBackRoutes(app: Hono<AppEnv>, deps: PullBackRouteDeps): void {
  mountRoute(app, pullBackJobRoute, async ({ caller, params, body }) => {
    assertCan(caller, body.businessId, "job.assign");
    const result = await deps.pullBackJob(caller.userId, { ...body, jobId: params.jobId });
    if (!result.ok) throw toHttpError(result.error);
    return result.value;
  });
}
