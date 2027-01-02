// HTTP side of jobs (spec 2026-12-13-2230-create-job).
import { createJob as createJobRoute } from "@jovi/shared";
import type { Hono } from "hono";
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
import { type JobHistoryRouteDeps, mountJobHistoryRoutes } from "./job-history.routes";
import { type JobImportRouteDeps, mountJobImportRoutes } from "./job-imports.routes";
import { type JobMarkPaidRouteDeps, mountJobMarkPaidRoutes } from "./job-mark-paid.routes";
import { type JobMoneyRouteDeps, mountJobMoneyRoutes } from "./job-money.routes";
import { type JobNowRouteDeps, mountJobNowRoutes } from "./job-now.routes";
import { type JobPercentRouteDeps, mountJobPercentRoutes } from "./job-percent.routes";
import {
  type JobPercentPreviewRouteDeps,
  mountJobPercentPreviewRoutes,
} from "./job-percent-preview.routes";
import { type JobSearchRouteDeps, mountJobSearchRoutes } from "./job-search.routes";
import { type JobSourceRouteDeps, mountJobSourceRoutes } from "./job-source.routes";
import { type JobStatusRouteDeps, mountJobStatusRoutes } from "./job-status.routes";
import { type JobTypesRouteDeps, mountJobTypesRoutes } from "./job-types.routes";
import { type JobWorkRouteDeps, mountJobWorkRoutes } from "./job-work.routes";
import { type JobsTableRouteDeps, mountJobsTableRoutes } from "./jobs-table.routes";
import { type MyScheduleRouteDeps, mountMyScheduleRoutes } from "./my-schedule.routes";
import { newJobRefused } from "./new-job-refused";
import { mountNextTimeNoteRoutes, type NextTimeNoteRouteDeps } from "./next-time-notes.routes";
import { mountOwnJobRoutes, type OwnJobRouteDeps } from "./own-jobs.routes";
import { mountSavedFiltersRoutes, type SavedFiltersRouteDeps } from "./saved-filters.routes";
import { mountThanksRoutes, type ThanksRouteDeps } from "./thanks.routes";

export interface JobRouteDeps
  extends JobStatusRouteDeps,
    JobCloseRouteDeps,
    JobMarkPaidRouteDeps,
    JobCorrectRouteDeps,
    JobCorrectionPreviewRouteDeps,
    JobCancelRouteDeps,
    JobEditRouteDeps,
    JobImportRouteDeps,
    JobNowRouteDeps,
    JobPercentRouteDeps,
    JobPercentPreviewRouteDeps,
    JobSourceRouteDeps,
    JobTypesRouteDeps,
    JobWorkRouteDeps,
    NextTimeNoteRouteDeps,
    ThanksRouteDeps,
    CanceledJobRouteDeps,
    JobDetailRouteDeps,
    JobHistoryRouteDeps,
    JobMoneyRouteDeps,
    BoardRouteDeps,
    CalendarRouteDeps,
    FreeTechsRouteDeps,
    MyScheduleRouteDeps,
    OwnJobRouteDeps,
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
  mountJobMarkPaidRoutes(app, deps);
  mountJobCorrectRoutes(app, deps);
  mountJobCorrectionPreviewRoutes(app, deps);
  mountJobCancelRoutes(app, deps);
  mountJobEditRoutes(app, deps, addressLimit);
  mountJobImportRoutes(app, deps);
  mountJobNowRoutes(app, deps);
  mountJobPercentRoutes(app, deps);
  mountJobPercentPreviewRoutes(app, deps);
  mountJobSourceRoutes(app, deps);
  mountJobWorkRoutes(app, deps);
  mountNextTimeNoteRoutes(app, deps);
  mountThanksRoutes(app, deps);
  mountCanceledJobRoutes(app, deps);
  mountJobDetailRoutes(app, deps);
  mountJobHistoryRoutes(app, deps);
  mountJobMoneyRoutes(app, deps);
  mountBoardRoutes(app, deps);
  mountCalendarRoutes(app, deps);
  mountFreeTechsRoutes(app, deps);
  mountMyScheduleRoutes(app, deps);
  mountOwnJobRoutes(app, deps, addressLimit);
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
    if (!result.ok) throw newJobRefused(result.error);
    return result.value;
  });
}
