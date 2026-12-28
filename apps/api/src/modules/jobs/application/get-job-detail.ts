// One job as the owner sees it (B157). The database decides what they may see.
import { err, type JobDetail, ok, type Result } from "@jovi/shared";
import { phoneToCall } from "./own-phone";
import type { JobDetailRepo } from "./ports";

export const getJobDetail =
  ({ details }: { details: JobDetailRepo }) =>
  async (
    userId: string,
    businessId: string,
    jobId: string,
  ): Promise<Result<JobDetail, "not_found">> => {
    const found = await details.view(userId, businessId, jobId);
    if (found.outcome !== "found") return err("not_found");
    const { job } = found;
    return ok({ ...job, techPhone: phoneToCall(userId, job.techId, job.techPhone ?? null) });
  };
