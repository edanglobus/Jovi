// HTTP side of a tech's ask for a fix (spec 2026-12-15-1025-ask-amount-fix).
import { createFixRequest, getJobLine, listFixRequests } from "@jovi/shared";
import type { Hono } from "hono";
import { conflict, notFound, validationFailed } from "../../../../platform/errors";
import { type AppEnv, assertCan, mountRoute } from "../../../../platform/http";
import { requestHash } from "../../../../platform/idempotency";
import type * as useCases from "../../application/fix-requests";

export interface FixRequestRouteDeps {
  getJobLine: ReturnType<typeof useCases.getJobLine>;
  askFix: ReturnType<typeof useCases.askFix>;
  listFixRequests: ReturnType<typeof useCases.listFixRequests>;
}

const notFoundError = () => notFound("not_found", "Not found");
const notDone = () =>
  conflict("illegal_status_change", "This job is not done, so it has no line to ask about");

export function mountFixRequestRoutes(app: Hono<AppEnv>, deps: FixRequestRouteDeps) {
  mountRoute(app, getJobLine, async ({ caller, params, query }) => {
    assertCan(caller, query.businessId, "balance.view_own");
    const result = await deps.getJobLine(caller.userId, { ...query, jobId: params.jobId });
    if (result.ok) return { line: result.value };
    switch (result.error) {
      case "not_found":
        throw notFoundError();
      case "illegal_status_change":
        throw notDone();
    }
  });

  mountRoute(app, createFixRequest, async ({ caller, params, body, idempotencyKey }) => {
    assertCan(caller, body.businessId, "balance.view_own");
    const result = await deps.askFix(
      caller.userId,
      { ...body, jobId: params.jobId },
      {
        key: idempotencyKey,
        requestHash: requestHash(createFixRequest.id, { params, body }),
      },
    );
    if (result.ok) return { fixRequest: result.value };
    switch (result.error) {
      case "not_found":
        throw notFoundError();
      case "illegal_status_change":
        throw notDone();
      case "fix_already_asked":
        throw conflict("fix_already_asked", "You already asked for a fix on this job");
      case "idempotency_key_reused":
        throw conflict(
          "idempotency_key_reused",
          "This Idempotency-Key was used for another request. Make a new key for each action",
        );
    }
  });

  mountRoute(app, listFixRequests, async ({ caller, query }) => {
    assertCan(caller, query.businessId, "balance.view_own");
    const result = await deps.listFixRequests(caller.userId, query);
    if (result.ok) return result.value;
    throw validationFailed([{ path: "cursor", message: "This cursor is not from this list" }]);
  });
}
