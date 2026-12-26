// HTTP side of Do it now (spec 2026-12-26-1930-today-shows-waiting-jobs).
import { doJobNow as doJobNowRoute } from "@jovi/shared";
import type { Hono } from "hono";
import { AppError, conflict, notFound } from "../../../../platform/errors";
import { type AppEnv, assertCan, mountRoute } from "../../../../platform/http";
import type { doJobNow } from "../../application/do-job-now";

export interface JobNowRouteDeps {
  doJobNow: ReturnType<typeof doJobNow>;
}

export function mountJobNowRoutes(app: Hono<AppEnv>, deps: JobNowRouteDeps) {
  mountRoute(app, doJobNowRoute, async ({ caller, params, body }) => {
    // The database checks the rest: a tech's own job, or job.create with job.view_all.
    assertCan(caller, body.businessId, ["job.update_status", "job.create"]);
    const answer = await deps.doJobNow(caller.userId, { ...body, jobId: params.jobId });
    switch (answer.outcome) {
      case "saved":
        return { techNotified: answer.techNotified };
      case "illegal":
        throw conflict(
          "illegal_status_change",
          "Only a taken job nobody set off to can be done now",
        );
      case "job_tech_changed":
        throw conflict("job_tech_changed", "This job has another tech now. Read the job again");
      case "not_found":
        throw notFound("not_found", "Not found");
      case "tech_busy":
        // Same as assign: the app shows the overlap warning, then sends again with allowOverlap.
        throw new AppError({
          kind: "conflict",
          code: "tech_busy",
          message: "This tech has another job now. Send again to do it anyway",
          details: answer.busyJobIds.map((id) => ({ path: "busyJobIds", message: id })),
        });
    }
  });
}
