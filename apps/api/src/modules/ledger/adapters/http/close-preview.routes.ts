// HTTP side of the close split preview (spec 2026-12-14-2105-close-split-preview).
import { previewJobClose } from "@jovi/shared";
import type { Hono } from "hono";
import { conflict, notFound } from "../../../../platform/errors";
import { type AppEnv, assertCan, mountRoute } from "../../../../platform/http";
import type { previewClose } from "../../application/preview-close";

export interface ClosePreviewRouteDeps {
  previewClose: ReturnType<typeof previewClose>;
}

export function mountClosePreviewRoutes(app: Hono<AppEnv>, deps: ClosePreviewRouteDeps) {
  mountRoute(app, previewJobClose, async ({ caller, params, body }) => {
    assertCan(caller, body.businessId, "job.close");
    const result = await deps.previewClose(caller.userId, { ...body, jobId: params.jobId });
    if (result.ok) return { preview: result.value };
    switch (result.error) {
      case "not_found":
        throw notFound("not_found", "Not found");
      case "illegal_status_change":
        throw conflict(
          "illegal_status_change",
          "This job can't be closed as done from where it is now",
        );
      case "job_tech_changed":
        throw conflict("job_tech_changed", "Another tech has this job now. Read the job again");
    }
  });
}
