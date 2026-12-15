// HTTP side of the job list and search (spec 2026-12-14-2130-search-filters).
import { searchJobs as searchJobsRoute } from "@jovi/shared";
import type { Hono } from "hono";
import { validationFailed } from "../../../../platform/errors";
import { type AppEnv, assertMember, mountRoute } from "../../../../platform/http";
import type { searchJobs } from "../../application/search-jobs";

export interface JobSearchRouteDeps {
  searchJobs: ReturnType<typeof searchJobs>;
}

export function mountJobSearchRoutes(app: Hono<AppEnv>, deps: JobSearchRouteDeps) {
  mountRoute(app, searchJobsRoute, async ({ caller, body }) => {
    // Across businesses the database scopes each one by live actions; one named business is
    // checked here first, so another business's id answers 404 without a query.
    if (body.businessId !== undefined) assertMember(caller, body.businessId);
    const result = await deps.searchJobs(caller.userId, body);
    if (result.ok) return result.value;
    throw validationFailed([{ path: "cursor", message: "This cursor is not from this list" }]);
  });
}
