// Module: jobs. Create jobs, change status, close jobs, job types. Publishes: JobCreated, JobStatusChanged, JobClosed.
// This file is the only public door into the module. Other modules import from here only.
import type { Db } from "../../platform/db";
import { createJobTypesRepo, type JobTypesRepo } from "./adapters/db/job-types.repo";
import { createJobsRepo, jobRow } from "./adapters/db/jobs.repo";
import { mountJobRoutes } from "./adapters/http/jobs.routes";
import { createJob } from "./application/create-job";

export type { JobTypesRepo };
export { jobRow, mountJobRoutes };

export function createJobsModule(deps: { db: Db }) {
  return {
    jobTypes: createJobTypesRepo(deps.db),
    createJob: createJob({ jobs: createJobsRepo(deps.db) }),
  };
}
