// HTTP side of take back (spec 2026-12-15-1947-take-back-job).
import { takeBackJob as takeBackJobRoute } from "@jovi/shared";
import type { Hono } from "hono";
import { AppError, conflict, notFound, validationFailed } from "../../../../platform/errors";
import { type AppEnv, assertCan, mountRoute } from "../../../../platform/http";
import type { TakeBackError, takeBackJob } from "../../application/take-back";

export interface TakeBackRouteDeps {
  takeBackJob: ReturnType<typeof takeBackJob>;
}

function toHttpError(error: TakeBackError): Error {
  switch (error.code) {
    case "invalid":
      return validationFailed(error.problems);
    case "not_found":
      return notFound("not_found", "Not found");
    case "illegal_status_change":
      return conflict(
        "illegal_status_change",
        "This job can't be taken back from where it is now. Only an accepted or on the way job can",
      );
    case "tech_busy":
      // The app shows the overlap warning, then sends again with allowOverlap (F11).
      return new AppError({
        kind: "conflict",
        code: "tech_busy",
        message: "This tech has another job at that time. Send again to assign anyway",
        details: error.busyJobIds.map((id) => ({ path: "busyJobIds", message: id })),
      });
  }
}

export function mountTakeBackRoutes(app: Hono<AppEnv>, deps: TakeBackRouteDeps): void {
  mountRoute(app, takeBackJobRoute, async ({ caller, params, body }) => {
    assertCan(caller, body.businessId, "job.assign");
    const result = await deps.takeBackJob(caller.userId, { ...body, jobId: params.jobId });
    if (!result.ok) throw toHttpError(result.error);
    return result.value;
  });
}
