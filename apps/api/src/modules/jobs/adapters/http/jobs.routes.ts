// HTTP side of jobs (spec 2026-12-13-2230-create-job).
import { createJob as createJobRoute } from "@jovi/shared";
import type { Hono } from "hono";
import { AppError, conflict, validationFailed } from "../../../../platform/errors";
import { type AppEnv, assertCan, mountRoute } from "../../../../platform/http";
import { createAddressLimiter, type RateLimits } from "../../../../platform/rate-limit";
import type { createJob } from "../../application/create-job";
import { type AddressRouteDeps, mountAddressRoutes } from "./addresses.routes";
import { type BoardRouteDeps, mountBoardRoutes } from "./board.routes";
import { type CalendarRouteDeps, mountCalendarRoutes } from "./calendar.routes";
import { type CanceledJobRouteDeps, mountCanceledJobRoutes } from "./canceled-job.routes";
import { type EstimateRouteDeps, mountEstimateRoutes } from "./estimates.routes";
import { type FreeTechsRouteDeps, mountFreeTechsRoutes } from "./free-techs.routes";
import { type JobCancelRouteDeps, mountJobCancelRoutes } from "./job-cancel.routes";
import { type JobCloseRouteDeps, mountJobCloseRoutes } from "./job-close.routes";
import { type JobCorrectRouteDeps, mountJobCorrectRoutes } from "./job-correct.routes";
import {
  type JobCorrectionPreviewRouteDeps,
  mountJobCorrectionPreviewRoutes,
} from "./job-correction-preview.routes";
import { type JobDetailRouteDeps, mountJobDetailRoutes } from "./job-detail.routes";
import { type JobEditRouteDeps, mountJobEditRoutes } from "./job-edit.routes";
import { type JobMoneyRouteDeps, mountJobMoneyRoutes } from "./job-money.routes";
import { type JobPercentRouteDeps, mountJobPercentRoutes } from "./job-percent.routes";
import {
  type JobPercentPreviewRouteDeps,
  mountJobPercentPreviewRoutes,
} from "./job-percent-preview.routes";
import { type JobSearchRouteDeps, mountJobSearchRoutes } from "./job-search.routes";
import { type JobStatusRouteDeps, mountJobStatusRoutes } from "./job-status.routes";
import { type JobTypesRouteDeps, mountJobTypesRoutes } from "./job-types.routes";
import { type JobWorkRouteDeps, mountJobWorkRoutes } from "./job-work.routes";
import { type JobsTableRouteDeps, mountJobsTableRoutes } from "./jobs-table.routes";
import { type MyScheduleRouteDeps, mountMyScheduleRoutes } from "./my-schedule.routes";
import { mountSavedFiltersRoutes, type SavedFiltersRouteDeps } from "./saved-filters.routes";

export interface JobRouteDeps
  extends JobStatusRouteDeps,
    JobCloseRouteDeps,
    JobCorrectRouteDeps,
    JobCorrectionPreviewRouteDeps,
    JobCancelRouteDeps,
    JobEditRouteDeps,
    JobPercentRouteDeps,
    JobPercentPreviewRouteDeps,
    JobTypesRouteDeps,
    JobWorkRouteDeps,
    CanceledJobRouteDeps,
    JobDetailRouteDeps,
    JobMoneyRouteDeps,
    BoardRouteDeps,
    CalendarRouteDeps,
    FreeTechsRouteDeps,
    MyScheduleRouteDeps,
    JobSearchRouteDeps,
    JobsTableRouteDeps,
    SavedFiltersRouteDeps,
    EstimateRouteDeps,
    AddressRouteDeps {
  createJob: ReturnType<typeof createJob>;
  /** Shared by every API instance (B178). */
  rateLimits: RateLimits;
}

export function mountJobRoutes(app: Hono<AppEnv>, deps: JobRouteDeps) {
  // Shared by every Places call: suggest, resolve and the create and edit lookups (B207).
  const addressLimit = createAddressLimiter(deps.rateLimits);
  mountJobTypesRoutes(app, deps);
  mountJobStatusRoutes(app, deps);
  mountJobCloseRoutes(app, deps);
  mountJobCorrectRoutes(app, deps);
  mountJobCorrectionPreviewRoutes(app, deps);
  mountJobCancelRoutes(app, deps);
  mountJobEditRoutes(app, deps, addressLimit);
  mountJobPercentRoutes(app, deps);
  mountJobPercentPreviewRoutes(app, deps);
  mountJobWorkRoutes(app, deps);
  mountCanceledJobRoutes(app, deps);
  mountJobDetailRoutes(app, deps);
  mountJobMoneyRoutes(app, deps);
  mountBoardRoutes(app, deps);
  mountCalendarRoutes(app, deps);
  mountFreeTechsRoutes(app, deps);
  mountMyScheduleRoutes(app, deps);
  mountJobSearchRoutes(app, deps);
  mountJobsTableRoutes(app, deps);
  mountSavedFiltersRoutes(app, deps);
  mountEstimateRoutes(app, deps);
  mountAddressRoutes(app, deps, addressLimit);
  mountRoute(app, createJobRoute, async ({ caller, body }) => {
    assertCan(caller, body.businessId, "job.create");
    // Over the address limit: no lookup, the job saves with no place.
    const placeId =
      body.placeId && (await addressLimit.hit(caller.userId)) ? body.placeId : undefined;
    const result = await deps.createJob(caller.userId, { ...body, placeId });
    if (result.ok) return result.value;
    switch (result.error.code) {
      case "invalid":
        throw validationFailed(result.error.problems);
      case "open_job_exists":
        // The app shows the warning, then sends again with allowOpenJob (F1).
        throw new AppError({
          kind: "conflict",
          code: "open_job_exists",
          message: "This phone already has an open job. Send again to create another one",
          details: result.error.openJobIds.map((id) => ({ path: "openJobIds", message: id })),
        });
      case "job_id_taken":
        throw conflict("job_id_taken", "This job id is already used. Make a new id and try again");
    }
  });
}
