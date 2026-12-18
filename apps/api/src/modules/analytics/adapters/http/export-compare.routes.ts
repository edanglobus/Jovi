// HTTP side of the compare export (spec 2026-12-18-2130-compare-export). The file holds every job
// of both months and the business numbers, so it needs job.view_all and analytics.view_all too
// (export.run is the route's access). analytics.view_all is checked live again by the month read.
import { exportCompare as exportCompareRoute } from "@jovi/shared";
import type { Hono } from "hono";
import { AppError, permissionDenied } from "../../../../platform/errors";
import { type AppEnv, assertCan, mountRoute } from "../../../../platform/http";
import type { exportCompare } from "../../application/export-compare";

export interface ExportCompareRouteDeps {
  exportCompare: ReturnType<typeof exportCompare>;
}

export function mountExportCompareRoutes(app: Hono<AppEnv>, deps: ExportCompareRouteDeps) {
  mountRoute(app, exportCompareRoute, async ({ caller, body }) => {
    assertCan(caller, body.businessId, "job.view_all");
    assertCan(caller, body.businessId, "analytics.view_all");
    const result = await deps.exportCompare(caller.userId, body);
    if (result.ok) return result.value;
    if (result.error === "permission_denied") throw permissionDenied();
    throw new AppError({
      kind: "unprocessable",
      code: "export_too_large",
      message: "Too many jobs for one file. Pick other months",
    });
  });
}
