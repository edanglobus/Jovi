// Owner cancels a job no one has taken yet (F1 "cancel needs a reason"). A taken job closes as
// customer canceled instead (close-job.ts). The database closes the job's open offers.
import { err, type Job, ok, type Result } from "@jovi/shared";
import type { JobCancelRepo } from "./ports";

export type CancelJobError = "illegal_status_change" | "not_found";

export const cancelJob =
  ({ cancels }: { cancels: JobCancelRepo }) =>
  async (
    userId: string,
    input: { businessId: string; jobId: string; reason: string },
  ): Promise<Result<{ job: Job }, CancelJobError>> => {
    const canceled = await cancels.cancel(userId, input.businessId, input.jobId, input.reason);
    switch (canceled.outcome) {
      case "canceled":
        return ok({ job: canceled.job });
      case "illegal":
        return err("illegal_status_change");
      case "not_found":
        return err("not_found");
    }
  };
