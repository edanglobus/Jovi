// HTTP side of the owner's tech share preview (spec 2026-12-19-0335-job-percent-screens, B187).
import { previewJobPercent as previewRoute } from "@jovi/shared";
import type { Hono } from "hono";
import { conflict, notFound } from "../../../../platform/errors";
import { type AppEnv, assertCan, mountRoute } from "../../../../platform/http";
import type { previewJobPercent } from "../../application/preview-job-percent";

export interface JobPercentPreviewRouteDeps {
  previewJobPercent: ReturnType<typeof previewJobPercent>;
}

export function mountJobPercentPreviewRoutes(app: Hono<AppEnv>, deps: JobPercentPreviewRouteDeps) {
  mountRoute(app, previewRoute, async ({ caller, params, query }) => {
    assertCan(caller, query.businessId, "team.manage");
    const result = await deps.previewJobPercent(caller.userId, { ...query, jobId: params.jobId });
    if (result.ok) return { preview: result.value };
    if (result.error === "not_found") throw notFound("not_found", "Not found");
    throw conflict(
      "illegal_status_change",
      "This job is closed. A closed job keeps the percent it closed with",
    );
  });
}
