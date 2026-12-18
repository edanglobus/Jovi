// HTTP side of the owner's correction preview (spec 2026-12-18-2300-web-owner-correction, B240).
import { previewJobCorrection as previewRoute } from "@jovi/shared";
import type { Hono } from "hono";
import { conflict, notFound } from "../../../../platform/errors";
import { type AppEnv, assertCan, mountRoute } from "../../../../platform/http";
import type { previewCorrection } from "../../application/correct-amount";

export interface JobCorrectionPreviewRouteDeps {
  previewCorrection: ReturnType<typeof previewCorrection>;
}

export function mountJobCorrectionPreviewRoutes(
  app: Hono<AppEnv>,
  deps: JobCorrectionPreviewRouteDeps,
) {
  mountRoute(app, previewRoute, async ({ caller, params, query }) => {
    assertCan(caller, query.businessId, "job.change_amount_after_close");
    const result = await deps.previewCorrection(caller.userId, { ...query, jobId: params.jobId });
    if (result.ok) return { preview: result.value };
    if (result.error === "not_found") throw notFound("not_found", "Not found");
    throw conflict("illegal_status_change", "Only a done job has an amount to correct");
  });
}
