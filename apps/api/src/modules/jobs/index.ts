// Module: jobs. Create jobs, change status, close jobs, job types. Publishes: JobCreated, JobStatusChanged, JobClosed.
// This file is the only public door into the module. Other modules import from here only.
import type { Db } from "../../platform/db";
import { createJobTypesRepo, type JobTypesRepo } from "./adapters/db/job-types.repo";

export type { JobTypesRepo };

export function createJobsModule(deps: { db: Db }) {
  return { jobTypes: createJobTypesRepo(deps.db) };
}
