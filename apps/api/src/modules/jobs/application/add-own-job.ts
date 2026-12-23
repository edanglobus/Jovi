// A tech adds a job for a business they work for and holds it at once (B435). Same checks as
// createJob before the save. The answer is the job only: nothing says whether the customer was known.
// Spec: agent-os/specs/2026-12-23-0032-tech-adds-job
import type { OwnJob } from "@jovi/shared";
import { checkNewJob, type NewJobResult, notSaved } from "./create-job";
import type { PlaceLookup } from "./place-lookup";
import type { JobsRepo, OwnJobRow, OwnJobsRepo } from "./ports";

export type NewOwnJob = Omit<OwnJobRow, "place"> & { placeId?: string | undefined };

export const addOwnJob = (deps: {
  jobs: Pick<JobsRepo, "jobTypeFields">;
  ownJobs: OwnJobsRepo;
  places: PlaceLookup;
}) => {
  const check = checkNewJob(deps);
  return async (userId: string, input: NewOwnJob): Promise<NewJobResult<{ job: OwnJob }>> => {
    const checked = await check(userId, input);
    if (!checked.ok) return checked;
    const { placeId: _, ...row } = input;
    const saved = await deps.ownJobs.add(userId, { ...row, ...checked.value });
    switch (saved.outcome) {
      case "created":
      case "existing": {
        const { customerId: _hidden, ...job } = saved.job;
        return { ok: true, value: { job } };
      }
      default:
        return { ok: false, error: notSaved(saved) };
    }
  };
};
