// HTTP side of the owner's amount correction (spec 2026-12-14-0600-ledger-balance).
import { correctJobAmount as correctRoute } from "@jovi/shared";
import type { Hono } from "hono";
import { conflict, notFound } from "../../../../platform/errors";
import { type AppEnv, assertCan, mountRoute } from "../../../../platform/http";
import { requestHash } from "../../../../platform/idempotency";
import type { correctJobAmount } from "../../application/correct-amount";

export interface JobCorrectRouteDeps {
  correctJobAmount: ReturnType<typeof correctJobAmount>;
}

export function mountJobCorrectRoutes(app: Hono<AppEnv>, deps: JobCorrectRouteDeps) {
  mountRoute(app, correctRoute, async ({ caller, params, body, idempotencyKey }) => {
    assertCan(caller, body.businessId, "job.change_amount_after_close");
    const result = await deps.correctJobAmount(
      caller.userId,
      { ...body, jobId: params.jobId },
      { key: idempotencyKey, requestHash: requestHash(correctRoute.id, { params, body }) },
    );
    if (result.ok) return result.value;
    switch (result.error) {
      case "not_found":
        throw notFound("not_found", "Not found");
      case "illegal_status_change":
        throw conflict("illegal_status_change", "Only a done job has an amount to correct");
      case "idempotency_key_reused":
        throw conflict(
          "idempotency_key_reused",
          "This Idempotency-Key was used for another request. Make a new key for each action",
        );
      case "parts_above_amount_not_confirmed":
        throw conflict(
          "parts_above_amount_not_confirmed",
          "The parts cost more than the job. Ask the person to confirm, then send again",
        );
    }
  });
}
