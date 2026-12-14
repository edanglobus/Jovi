// HTTP side of job types (spec 2026-12-14-1150-create-job-screen).
import { listJobTypes } from "@jovi/shared";
import type { Hono } from "hono";
import { type AppEnv, assertMember, mountRoute } from "../../../../platform/http";
import type { JobTypesReader } from "../../application/ports";

export interface JobTypesRouteDeps {
  jobTypes: JobTypesReader;
}

export function mountJobTypesRoutes(app: Hono<AppEnv>, deps: JobTypesRouteDeps) {
  // Any member: techs see job types on offers and jobs. Not a member: 404 before the database.
  mountRoute(app, listJobTypes, async ({ caller, query }) => {
    assertMember(caller, query.businessId);
    return { jobTypes: await deps.jobTypes.list(caller.userId, query.businessId) };
  });
}
