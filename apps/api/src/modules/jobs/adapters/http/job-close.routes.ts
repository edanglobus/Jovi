// HTTP side of close job (spec 2026-12-14-0400-close-job).
import { closeJob as closeJobRoute } from "@jovi/shared";
import type { Hono } from "hono";
import { conflict, notFound } from "../../../../platform/errors";
import { type AppEnv, assertCan, mountRoute } from "../../../../platform/http";
import { requestHash } from "../../../../platform/idempotency";
import type { closeJob } from "../../application/close-job";

export interface JobCloseRouteDeps {
  closeJob: ReturnType<typeof closeJob>;
}

export function mountJobCloseRoutes(app: Hono<AppEnv>, deps: JobCloseRouteDeps) {
  mountRoute(app, closeJobRoute, async ({ caller, params, body, idempotencyKey }) => {
    assertCan(caller, body.businessId, "job.close");
    const result = await deps.closeJob(
      caller.userId,
      { ...body, jobId: params.jobId },
      { key: idempotencyKey, requestHash: requestHash(closeJobRoute.id, { params, body }) },
    );
    if (result.ok) return result.value;
    switch (result.error) {
      case "not_found":
        throw notFound("not_found", "Not found");
      case "illegal_status_change":
        throw conflict(
          "illegal_status_change",
          "This job can't be closed that way from where it is now",
        );
      case "job_tech_changed":
        throw conflict("job_tech_changed", "Another tech has this job now. Read the job again");
      case "parts_above_amount_not_confirmed":
        throw conflict(
          "parts_above_amount_not_confirmed",
          "The parts cost more than the job. Ask the person to confirm, then send again",
        );
      case "idempotency_key_reused":
        throw conflict(
          "idempotency_key_reused",
          "This Idempotency-Key was used for another request. Make a new key for each action",
        );
    }
  });
}
