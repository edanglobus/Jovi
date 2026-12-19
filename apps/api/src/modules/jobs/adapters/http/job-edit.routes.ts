// HTTP side of edit a job (spec 2026-12-15-1030-edit-job).
import { editJob as editJobRoute } from "@jovi/shared";
import type { Hono } from "hono";
import { conflict, notFound, validationFailed } from "../../../../platform/errors";
import { type AppEnv, assertCan, mountRoute } from "../../../../platform/http";
import type { Limiter } from "../../../../platform/rate-limit";
import type { editJob } from "../../application/edit-job";

export interface JobEditRouteDeps {
  editJob: ReturnType<typeof editJob>;
}

export function mountJobEditRoutes(
  app: Hono<AppEnv>,
  deps: JobEditRouteDeps,
  addressLimit: Limiter,
) {
  mountRoute(app, editJobRoute, async ({ caller, params, body }) => {
    assertCan(caller, body.businessId, "job.create");
    // The answer is the whole job, so the caller must see every job too (same as the database).
    assertCan(caller, body.businessId, "job.view_all");
    // Over the address limit: no lookup, so a new address clears the place.
    const placeId =
      body.placeId && (await addressLimit.hit(caller.userId)) ? body.placeId : undefined;
    // B204 contract first: allowOverlap reaches the use case in the build phase.
    const { allowOverlap: _allowOverlap, ...edit } = body;
    const result = await deps.editJob(caller.userId, { ...edit, placeId, jobId: params.jobId });
    if (result.ok) return result.value;
    switch (result.error.code) {
      case "invalid":
        throw validationFailed(result.error.problems);
      case "illegal_status_change":
        throw conflict(
          "illegal_status_change",
          "This job is closed. Fix a closed job's amount with a correction",
        );
      case "not_found":
        throw notFound("not_found", "Not found");
    }
  });
}
