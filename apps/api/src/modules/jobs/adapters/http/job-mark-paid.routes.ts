// HTTP side of Mark paid on a job closed as not paid (spec 2026-12-29-1700-close-not-paid).
import { markJobPaid as markJobPaidRoute } from "@jovi/shared";
import type { Hono } from "hono";
import { type AppEnv, assertCan, mountRoute } from "../../../../platform/http";
import { requestHash } from "../../../../platform/idempotency";
import type { markJobPaid } from "../../application/mark-paid";
import { closeAnswered } from "./job-close.routes";

export interface JobMarkPaidRouteDeps {
  markJobPaid: ReturnType<typeof markJobPaid>;
}

export function mountJobMarkPaidRoutes(app: Hono<AppEnv>, deps: JobMarkPaidRouteDeps) {
  mountRoute(app, markJobPaidRoute, async ({ caller, params, body, idempotencyKey }) => {
    assertCan(caller, body.businessId, "job.close");
    const result = await deps.markJobPaid(
      caller.userId,
      { ...body, jobId: params.jobId },
      { key: idempotencyKey, requestHash: requestHash(markJobPaidRoute.id, { params, body }) },
    );
    return closeAnswered(result);
  });
}
