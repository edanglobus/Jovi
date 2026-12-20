// The owner sets a job type's tech percent (B298, Edan on #485). Close order: the job's percent,
// then this, then the tech's, then the business default. null clears it. The type keeps its id.
import { err, type JobTypePercent, ok, type Result } from "@jovi/shared";
import type { JobTypePercents } from "./ports";

export type SetJobTypePercentError = "not_found" | "invalid_percent";

export const setJobTypePercent =
  ({ jobTypes }: { jobTypes: Pick<JobTypePercents, "setPercent"> }) =>
  async (
    userId: string,
    input: { businessId: string; jobTypeId: string; techPercent: number | null },
  ): Promise<Result<{ percent: JobTypePercent }, SetJobTypePercentError>> => {
    const set = await jobTypes.setPercent(
      userId,
      input.businessId,
      input.jobTypeId,
      input.techPercent,
    );
    if (set.outcome === "changed") return ok({ percent: set.percent });
    return err(set.outcome);
  };
