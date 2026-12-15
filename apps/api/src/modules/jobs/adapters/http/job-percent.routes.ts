// HTTP side of the job percent (spec 2026-12-15-0628-job-percent).
import { setJobPercent as setJobPercentRoute } from "@jovi/shared";
import type { Hono } from "hono";
import { conflict, notFound, validationFailed } from "../../../../platform/errors";
import { type AppEnv, assertCan, mountRoute } from "../../../../platform/http";
import type { setJobPercent } from "../../application/set-job-percent";

export interface JobPercentRouteDeps {
  setJobPercent: ReturnType<typeof setJobPercent>;
}

export function mountJobPercentRoutes(app: Hono<AppEnv>, deps: JobPercentRouteDeps) {
  mountRoute(app, setJobPercentRoute, async ({ caller, params, body }) => {
    assertCan(caller, body.businessId, "team.manage");
    const result = await deps.setJobPercent(caller.userId, { ...body, jobId: params.jobId });
    if (result.ok) return result.value;
    switch (result.error) {
      case "illegal_status_change":
        throw conflict(
          "illegal_status_change",
          "This job is closed. A closed job keeps the percent it closed with",
        );
      case "not_found":
        throw notFound("not_found", "Not found");
      case "invalid_percent":
        // The contract checks first, so only the database's own check lands here.
        throw validationFailed([{ path: "jobPercent", message: "Use a whole number 0-100" }]);
    }
  });
}
