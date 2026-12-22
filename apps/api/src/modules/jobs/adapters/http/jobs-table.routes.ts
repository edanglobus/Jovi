// HTTP side of the owner's Jobs table (spec 2026-12-22-1800-jobs-table-api).
import { searchJobsTable as searchJobsTableRoute } from "@jovi/shared";
import type { Hono } from "hono";
import { validationFailed } from "../../../../platform/errors";
import { type AppEnv, assertCan, mountRoute } from "../../../../platform/http";
import type { searchJobsTable } from "../../application/search-jobs-table";

export interface JobsTableRouteDeps {
  searchJobsTable: ReturnType<typeof searchJobsTable>;
}

export function mountJobsTableRoutes(app: Hono<AppEnv>, deps: JobsTableRouteDeps) {
  mountRoute(app, searchJobsTableRoute, async ({ caller, body }) => {
    assertCan(caller, body.businessId, "job.view_all");
    const result = await deps.searchJobsTable(caller.userId, body);
    if (result.ok) return result.value;
    throw validationFailed([{ path: "cursor", message: "This cursor is not from this list" }]);
  });
}
