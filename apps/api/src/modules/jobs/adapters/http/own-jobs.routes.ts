// HTTP side of a job a tech adds for themself, and its undo (B435).
// Spec: agent-os/specs/2026-12-23-0032-tech-adds-job
import { addOwnJob as addOwnJobRoute, undoOwnJob as undoOwnJobRoute } from "@jovi/shared";
import type { Hono } from "hono";
import { conflict, notFound } from "../../../../platform/errors";
import { type AppEnv, assertCan, mountRoute } from "../../../../platform/http";
import type { Limiter } from "../../../../platform/rate-limit";
import type { addOwnJob } from "../../application/add-own-job";
import type { undoOwnJob } from "../../application/undo-own-job";
import { newJobRefused } from "./new-job-refused";

export interface OwnJobRouteDeps {
  addOwnJob: ReturnType<typeof addOwnJob>;
  undoOwnJob: ReturnType<typeof undoOwnJob>;
}

export function mountOwnJobRoutes(app: Hono<AppEnv>, deps: OwnJobRouteDeps, addressLimit: Limiter) {
  mountRoute(app, addOwnJobRoute, async ({ caller, body }) => {
    assertCan(caller, body.businessId, "job.add_own");
    // Over the address limit: no lookup, the job saves with no place.
    const placeId =
      body.placeId && (await addressLimit.hit(caller.userId)) ? body.placeId : undefined;
    const result = await deps.addOwnJob(caller.userId, { ...body, placeId });
    if (!result.ok) throw newJobRefused(result.error);
    return result.value;
  });

  mountRoute(app, undoOwnJobRoute, async ({ caller, params, body }) => {
    assertCan(caller, body.businessId, "job.add_own");
    const { jobId } = params;
    switch (await deps.undoOwnJob(caller.userId, { businessId: body.businessId, jobId })) {
      case "undone":
        return { jobId };
      case "too_late":
        throw conflict("undo_too_late", "It is too late to undo this job");
      case "not_found":
        throw notFound("not_found", "Not found");
    }
  });
}
