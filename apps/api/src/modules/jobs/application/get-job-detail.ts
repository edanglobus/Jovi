// One job as the owner sees it (B157). The database decides what they may see.
import { err, type JobDetail, ok, type Result } from "@jovi/shared";
import type { JobDetailRepo } from "./ports";

export const getJobDetail =
  ({ details }: { details: JobDetailRepo }) =>
  async (
    userId: string,
    businessId: string,
    jobId: string,
  ): Promise<Result<JobDetail, "not_found">> => {
    const found = await details.view(userId, businessId, jobId);
    return found.outcome === "found" ? ok(found.job) : err("not_found");
  };
