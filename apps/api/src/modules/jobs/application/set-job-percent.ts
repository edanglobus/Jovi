// Owner sets the split percent of one open job (B65, F4 "overridable per job"). Close and the
// close preview use it before the tech's percent and the business default. null clears it.
import { err, type JobPercent, ok, type Result } from "@jovi/shared";
import type { JobPercentRepo } from "./ports";

export type SetJobPercentError = "not_found" | "illegal_status_change" | "invalid_percent";

export const setJobPercent =
  ({ percents }: { percents: JobPercentRepo }) =>
  async (
    userId: string,
    input: { businessId: string; jobId: string; jobPercent: number | null },
  ): Promise<Result<{ percent: JobPercent }, SetJobPercentError>> => {
    const set = await percents.set(userId, input.businessId, input.jobId, input.jobPercent);
    switch (set.outcome) {
      case "changed":
        return ok({ percent: set.percent });
      case "illegal":
        return err("illegal_status_change");
      case "not_found":
        return err("not_found");
      case "invalid_percent":
        return err("invalid_percent");
    }
  };
