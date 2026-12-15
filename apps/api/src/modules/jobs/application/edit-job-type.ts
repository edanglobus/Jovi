// Rename a job type or change its price range (B112). Jobs keep the old name and price: the
// database answers a new version when jobs use the type.
import type { JobType } from "@jovi/shared";
import type { EditJobTypeOutcome, JobTypeChanges, JobTypesWriter } from "./ports";

export type EditJobTypeError = Exclude<EditJobTypeOutcome["outcome"], "edited">;

export const editJobType =
  ({ jobTypes }: { jobTypes: Pick<JobTypesWriter, "edit"> }) =>
  async (
    userId: string,
    input: JobTypeChanges & { businessId: string; jobTypeId: string },
  ): Promise<{ ok: true; value: JobType } | { ok: false; error: EditJobTypeError }> => {
    const { businessId, jobTypeId, ...changes } = input;
    const saved = await jobTypes.edit(userId, businessId, jobTypeId, changes);
    if (saved.outcome === "edited") return { ok: true, value: saved.jobType };
    return { ok: false, error: saved.outcome };
  };
