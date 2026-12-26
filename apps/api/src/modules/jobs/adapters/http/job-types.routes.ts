// HTTP side of job types (spec 2026-12-14-1150-create-job-screen; add, edit and archive:
// 2026-12-15-2100-edit-job-types, B112; tech percent per job type: 2026-12-20-1830-job-type-percent,
// B298).
import {
  addJobType as addJobTypeRoute,
  archiveJobType as archiveJobTypeRoute,
  editJobType as editJobTypeRoute,
  listJobTypePercents as listJobTypePercentsRoute,
  listJobTypes,
  setJobTypePercent as setJobTypePercentRoute,
} from "@jovi/shared";
import type { Hono } from "hono";
import { conflict, notFound, validationFailed } from "../../../../platform/errors";
import { type AppEnv, assertCan, assertMember, mountRoute } from "../../../../platform/http";
import { requestHash } from "../../../../platform/idempotency";
import type { addJobType } from "../../application/add-job-type";
import type { archiveJobType } from "../../application/archive-job-type";
import type { editJobType } from "../../application/edit-job-type";
import type { listJobTypePercents } from "../../application/list-job-type-percents";
import type { JobTypesReader } from "../../application/ports";
import type { setJobTypePercent } from "../../application/set-job-type-percent";

export interface JobTypesRouteDeps {
  jobTypes: JobTypesReader;
  addJobType: ReturnType<typeof addJobType>;
  editJobType: ReturnType<typeof editJobType>;
  archiveJobType: ReturnType<typeof archiveJobType>;
  listJobTypePercents: ReturnType<typeof listJobTypePercents>;
  setJobTypePercent: ReturnType<typeof setJobTypePercent>;
}

const nameTaken = () =>
  conflict("job_type_name_taken", "A job type with this name already exists. Pick another name");
const typeNotFound = () => notFound("not_found", "Not found");

export function mountJobTypesRoutes(app: Hono<AppEnv>, deps: JobTypesRouteDeps) {
  // Any member: techs see job types on offers and jobs. Not a member: 404 before the database.
  mountRoute(app, listJobTypes, async ({ caller, query }) => {
    assertMember(caller, query.businessId);
    return { jobTypes: await deps.jobTypes.list(caller.userId, query.businessId) };
  });

  mountRoute(app, addJobTypeRoute, async ({ caller, body, idempotencyKey }) => {
    assertCan(caller, body.businessId, "business.manage");
    const result = await deps.addJobType(caller.userId, body, {
      key: idempotencyKey,
      requestHash: requestHash(addJobTypeRoute.id, { body }),
    });
    if (result.ok) return { jobType: result.value };
    switch (result.error) {
      case "job_type_name_taken":
        throw nameTaken();
      case "job_types_full":
        throw conflict(
          "job_types_full",
          "This business has the most job types it can have. Archive one first",
        );
      case "idempotency_key_reused":
        throw conflict(
          "idempotency_key_reused",
          "This Idempotency-Key was used for another request. Make a new key for each action",
        );
    }
  });

  mountRoute(app, editJobTypeRoute, async ({ caller, params, body }) => {
    assertCan(caller, body.businessId, "business.manage");
    const result = await deps.editJobType(caller.userId, { ...body, jobTypeId: params.jobTypeId });
    if (result.ok) return { jobType: result.value };
    switch (result.error.code) {
      case "not_found":
        throw typeNotFound();
      case "name_taken":
        throw nameTaken();
      case "price_range_invalid":
        // The sent min is above the stored max, or the other way round.
        throw validationFailed([
          { path: "priceMinCents", message: "Min price is above max price" },
        ]);
      case "unknown_question":
        throw validationFailed([
          {
            path: `fields.${result.error.at}.key`,
            message: "The job type has no question with this key",
          },
        ]);
    }
  });

  mountRoute(app, archiveJobTypeRoute, async ({ caller, params, body }) => {
    assertCan(caller, body.businessId, "business.manage");
    const result = await deps.archiveJobType(caller.userId, {
      businessId: body.businessId,
      jobTypeId: params.jobTypeId,
    });
    if (result.ok) return result.value;
    throw typeNotFound();
  });

  // Split percents are owner only (product-spec 8.6): team.manage, like setJobPercent.
  mountRoute(app, listJobTypePercentsRoute, async ({ caller, query }) => {
    assertCan(caller, query.businessId, "team.manage");
    return deps.listJobTypePercents(caller.userId, query);
  });

  mountRoute(app, setJobTypePercentRoute, async ({ caller, params, body }) => {
    assertCan(caller, body.businessId, "team.manage");
    const result = await deps.setJobTypePercent(caller.userId, {
      ...body,
      jobTypeId: params.jobTypeId,
    });
    if (result.ok) return result.value;
    switch (result.error) {
      case "not_found":
        throw typeNotFound();
      case "invalid_percent":
        // The contract checks first, so only the database's own check lands here.
        throw validationFailed([{ path: "techPercent", message: "Use a whole number 0-100" }]);
    }
  });
}
