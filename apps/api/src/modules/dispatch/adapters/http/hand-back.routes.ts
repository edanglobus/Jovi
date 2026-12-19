// HTTP side of hand back (spec 2026-12-15-1025-hand-back).
import { handBackJob as handBackJobRoute } from "@jovi/shared";
import type { Hono } from "hono";
import { conflict, notFound } from "../../../../platform/errors";
import { type AppEnv, assertCan, mountRoute } from "../../../../platform/http";
import { requestHash } from "../../../../platform/idempotency";
import type { handBackJob } from "../../application/hand-back";

export interface HandBackRouteDeps {
  handBackJob: ReturnType<typeof handBackJob>;
}

export function mountHandBackRoutes(app: Hono<AppEnv>, deps: HandBackRouteDeps): void {
  mountRoute(app, handBackJobRoute, async ({ caller, params, body, idempotencyKey }) => {
    assertCan(caller, body.businessId, "job.accept");
    const result = await deps.handBackJob(
      caller.userId,
      { ...body, jobId: params.jobId },
      { key: idempotencyKey, requestHash: requestHash(handBackJobRoute.id, { params, body }) },
    );
    if (result.ok) return;
    switch (result.error) {
      case "not_found":
        throw notFound("not_found", "Not found");
      case "illegal_status_change":
        throw conflict(
          "illegal_status_change",
          "This job can't be given back from where it is now. Only a job you haven't arrived at can",
        );
      case "idempotency_key_reused":
        throw conflict(
          "idempotency_key_reused",
          "This Idempotency-Key was used for another request. Make a new key for each action",
        );
    }
  });
}
