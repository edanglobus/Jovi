// HTTP side of support (B327): POST /v1/businesses/{b}/feedback.
// Spec: agent-os/specs/2026-12-22-0500-feedback
import { sendFeedback as sendFeedbackRoute } from "@jovi/shared";
import type { Hono } from "hono";
import { conflict, notFound, rateLimited } from "../../../../platform/errors";
import { type AppEnv, assertMember, mountRoute } from "../../../../platform/http";
import { requestHash } from "../../../../platform/idempotency";
import type { sendFeedback } from "../../application/send-feedback";

export interface SupportRouteDeps {
  sendFeedback: ReturnType<typeof sendFeedback>;
}

export function mountSupportRoutes(app: Hono<AppEnv>, deps: SupportRouteDeps): void {
  // signed_in plus assertMember: every role may send it; the database checks membership live.
  mountRoute(app, sendFeedbackRoute, async ({ caller, params, body, idempotencyKey }) => {
    assertMember(caller, params.businessId);
    const result = await deps.sendFeedback(caller.userId, params.businessId, body, {
      key: idempotencyKey,
      requestHash: requestHash(sendFeedbackRoute.id, { params, body }),
    });
    if (result.ok) return { feedback: result.value };
    switch (result.error) {
      case "not_found":
        throw notFound("not_found", "Not found");
      case "rate_limited":
        throw rateLimited(result.limit, result.retryAfterSeconds);
      case "idempotency_key_reused":
        throw conflict(
          "idempotency_key_reused",
          "This Idempotency-Key was used for another request. Make a new key for each action",
        );
    }
  });
}
