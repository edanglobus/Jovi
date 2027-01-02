// HTTP side of close job (spec 2026-12-14-0400-close-job).
import { closeJob as closeJobRoute, type Result } from "@jovi/shared";
import type { Hono } from "hono";
import { type AppError, conflict, notFound } from "../../../../platform/errors";
import { type AppEnv, assertCan, mountRoute } from "../../../../platform/http";
import { requestHash } from "../../../../platform/idempotency";
import type { CloseJobError, closeJob } from "../../application/close-job";
import type { MarkPaidError } from "../../application/mark-paid";

export interface JobCloseRouteDeps {
  closeJob: ReturnType<typeof closeJob>;
}

type CloseError = CloseJobError | MarkPaidError;

const refusals: Record<CloseError, () => AppError> = {
  not_found: () => notFound("not_found", "Not found"),
  illegal_status_change: () =>
    conflict("illegal_status_change", "This job can't be closed that way from where it is now"),
  job_tech_changed: () =>
    conflict("job_tech_changed", "Another tech has this job now. Read the job again"),
  invoice_paid: () =>
    conflict("invoice_paid", "The customer paid this job's invoice. Close it as paid"),
  lines_above_amount: () =>
    conflict("lines_above_amount", "The service fee and the parts are more than the whole amount"),
  parts_above_amount_not_confirmed: () =>
    conflict(
      "parts_above_amount_not_confirmed",
      "The parts cost more than the job. Ask the person to confirm, then send again",
    ),
  idempotency_key_reused: () =>
    conflict(
      "idempotency_key_reused",
      "This Idempotency-Key was used for another request. Make a new key for each action",
    ),
};

/** The value, or the refusal a close and a Mark paid say the same way. */
export function closeAnswered<Value>(result: Result<Value, CloseError>): Value {
  if (result.ok) return result.value;
  throw refusals[result.error]();
}

export function mountJobCloseRoutes(app: Hono<AppEnv>, deps: JobCloseRouteDeps) {
  mountRoute(app, closeJobRoute, async ({ caller, params, body, idempotencyKey }) => {
    assertCan(caller, body.businessId, "job.close");
    const result = await deps.closeJob(
      caller.userId,
      { ...body, jobId: params.jobId },
      { key: idempotencyKey, requestHash: requestHash(closeJobRoute.id, { params, body }) },
    );
    return closeAnswered(result);
  });
}
