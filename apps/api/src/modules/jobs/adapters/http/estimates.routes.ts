// HTTP side of estimates (B332, light F16). Who may close (price) a job may price it first: the
// token says job.close here, the database checks it and the own-job rule live.
// Spec: agent-os/specs/2026-12-22-1400-estimates
import {
  createEstimate as createEstimateRoute,
  decideEstimateByHand as decideEstimateByHandRoute,
  editEstimate as editEstimateRoute,
  getEstimate as getEstimateRoute,
  getJobEstimate as getJobEstimateRoute,
  resendEstimate as resendEstimateRoute,
  reviseEstimate as reviseEstimateRoute,
  sendEstimate as sendEstimateRoute,
} from "@jovi/shared";
import type { Hono } from "hono";
import { AppError, conflict, notFound } from "../../../../platform/errors";
import { type AppEnv, assertCan, mountRoute } from "../../../../platform/http";
import { requestHash } from "../../../../platform/idempotency";
import type {
  createEstimate,
  decideEstimateByHand,
  editEstimate,
  getEstimate,
  getJobEstimate,
  resendEstimate,
  reviseEstimate,
  sendEstimate,
} from "../../application/estimates";

export interface EstimateRouteDeps {
  createEstimate: ReturnType<typeof createEstimate>;
  getJobEstimate: ReturnType<typeof getJobEstimate>;
  getEstimate: ReturnType<typeof getEstimate>;
  editEstimate: ReturnType<typeof editEstimate>;
  sendEstimate: ReturnType<typeof sendEstimate>;
  resendEstimate: ReturnType<typeof resendEstimate>;
  reviseEstimate: ReturnType<typeof reviseEstimate>;
  decideEstimateByHand: ReturnType<typeof decideEstimateByHand>;
}

const unprocessable = (code: string, message: string) =>
  new AppError({ kind: "unprocessable", code, message });

/** One error per refusal any estimate route can answer; each route's contract lists its own. */
const refusals: Record<string, () => AppError> = {
  not_found: () => notFound("not_found", "Not found"),
  job_closed: () => conflict("job_closed", "The job is done or canceled: its price is settled"),
  estimate_exists: () =>
    conflict("estimate_exists", "This job already has an estimate. Open it instead"),
  estimate_frozen: () =>
    conflict("estimate_frozen", "Only a draft can be changed or sent. This estimate isn't one"),
  estimate_draft: () =>
    conflict("estimate_draft", "This estimate is a draft: edit or send it instead"),
  estimate_approved: () =>
    conflict("estimate_approved", "A version of this estimate is approved already"),
  not_newest: () => conflict("not_newest", "A newer version exists: revise that one"),
  already_decided: () =>
    conflict("already_decided", "This estimate, or another version of it, was decided already"),
  estimate_replaced: () =>
    conflict("estimate_replaced", "A newer version took its place: use that one"),
  estimate_expired: () =>
    conflict("estimate_expired", "Its price is not valid any more. Make a new version"),
  total_changed: () =>
    conflict("total_changed", "The total changed. Check it with the customer and try again"),
  estimate_changed: () =>
    conflict("estimate_changed", "The estimate changed. Read it again, then try again"),
  idempotency_key_reused: () =>
    conflict(
      "idempotency_key_reused",
      "This Idempotency-Key was used for another request. Make a new key for each action",
    ),
  total_too_large: () =>
    unprocessable("total_too_large", "The total with tax is above the highest job price"),
  no_lines: () => unprocessable("no_lines", "Add a line first"),
  no_customer_email: () =>
    unprocessable("no_customer_email", "Add the customer's email before sending"),
  no_business_address: () =>
    unprocessable("no_business_address", "Add the business address before sending"),
};

const refused = (code: string) => {
  const make = refusals[code];
  if (!make) throw new Error(`estimate refusal with no error: ${code}`);
  return make();
};

export function mountEstimateRoutes(app: Hono<AppEnv>, deps: EstimateRouteDeps) {
  mountRoute(app, createEstimateRoute, async ({ caller, params, body, idempotencyKey }) => {
    assertCan(caller, body.businessId, "job.close");
    const result = await deps.createEstimate(
      caller.userId,
      { ...body, jobId: params.jobId },
      { key: idempotencyKey, requestHash: requestHash(createEstimateRoute.id, { params, body }) },
    );
    if (result.ok) return { estimate: result.value };
    throw refused(result.error);
  });

  mountRoute(app, getJobEstimateRoute, async ({ caller, params, query }) => {
    assertCan(caller, query.businessId, "job.close");
    const result = await deps.getJobEstimate(caller.userId, query.businessId, params.jobId);
    if (result.ok) return { estimate: result.value };
    throw refused(result.error);
  });

  mountRoute(app, getEstimateRoute, async ({ caller, params, query }) => {
    assertCan(caller, query.businessId, "job.close");
    const result = await deps.getEstimate(caller.userId, query.businessId, params.estimateId);
    if (result.ok) return { estimate: result.value };
    throw refused(result.error);
  });

  mountRoute(app, editEstimateRoute, async ({ caller, params, body }) => {
    assertCan(caller, body.businessId, "job.close");
    const result = await deps.editEstimate(caller.userId, {
      ...body,
      estimateId: params.estimateId,
    });
    if (result.ok) return { estimate: result.value };
    throw refused(result.error);
  });

  mountRoute(app, sendEstimateRoute, async ({ caller, params, body, idempotencyKey }) => {
    assertCan(caller, body.businessId, "job.close");
    const result = await deps.sendEstimate(
      caller.userId,
      { ...body, estimateId: params.estimateId },
      { key: idempotencyKey, requestHash: requestHash(sendEstimateRoute.id, { params, body }) },
    );
    if (result.ok) return { estimate: result.value };
    throw refused(result.error);
  });

  mountRoute(app, resendEstimateRoute, async ({ caller, params, body, idempotencyKey }) => {
    assertCan(caller, body.businessId, "job.close");
    const result = await deps.resendEstimate(
      caller.userId,
      { businessId: body.businessId, estimateId: params.estimateId },
      { key: idempotencyKey, requestHash: requestHash(resendEstimateRoute.id, { params, body }) },
    );
    if (result.ok) return { estimate: result.value };
    throw refused(result.error);
  });

  mountRoute(app, reviseEstimateRoute, async ({ caller, params, body, idempotencyKey }) => {
    assertCan(caller, body.businessId, "job.close");
    const result = await deps.reviseEstimate(
      caller.userId,
      { businessId: body.businessId, estimateId: params.estimateId },
      { key: idempotencyKey, requestHash: requestHash(reviseEstimateRoute.id, { params, body }) },
    );
    if (result.ok) return { estimate: result.value };
    throw refused(result.error);
  });

  mountRoute(app, decideEstimateByHandRoute, async ({ caller, params, body, idempotencyKey }) => {
    assertCan(caller, body.businessId, "job.view_all");
    const result = await deps.decideEstimateByHand(
      caller.userId,
      { ...body, estimateId: params.estimateId },
      {
        key: idempotencyKey,
        requestHash: requestHash(decideEstimateByHandRoute.id, { params, body }),
      },
    );
    if (result.ok) return { estimate: result.value };
    throw refused(result.error);
  });
}
