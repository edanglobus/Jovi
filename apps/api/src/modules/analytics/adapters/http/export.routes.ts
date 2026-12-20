// HTTP side of the Excel export of the job list (spec 2026-12-15-0200-history-export).
import { exportJobs as exportJobsRoute } from "@jovi/shared";
import type { Hono } from "hono";
import { AppError, notFound } from "../../../../platform/errors";
import { type AppEnv, assertMember, mountRoute } from "../../../../platform/http";
import type { exportJobs } from "../../application/export-jobs";

export interface ExportRouteDeps {
  exportJobs: ReturnType<typeof exportJobs>;
}

export function mountExportRoutes(app: Hono<AppEnv>, deps: ExportRouteDeps) {
  mountRoute(app, exportJobsRoute, async ({ caller, body }) => {
    // Same rule as searchJobs: one named business is checked here, so another business's id
    // answers 404 before any query; across businesses the database scopes each one live.
    if (body.businessId !== undefined) assertMember(caller, body.businessId);
    const result = await deps.exportJobs(caller.userId, body);
    if (result.ok) return result.value;
    if (result.error === "not_found") throw notFound("not_found", "Not found");
    throw tooLarge();
  });
}

/** Also answered by the queue route (export-queue.routes.ts). */
export const tooLarge = () =>
  new AppError({
    kind: "unprocessable",
    code: "export_too_large",
    message: "Too many jobs for one file. Narrow the filters",
  });
