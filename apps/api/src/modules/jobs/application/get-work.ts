// The tech's own active job as they work it (B15). The database decides what they may see.
import { err, type JobWork, ok, type Result } from "@jovi/shared";
import type { JobWorkRepo } from "./ports";

export const getWork =
  ({ works }: { works: JobWorkRepo }) =>
  async (
    userId: string,
    businessId: string,
    jobId: string,
  ): Promise<Result<JobWork, "not_found">> => {
    const found = await works.view(userId, businessId, jobId);
    return found.outcome === "found" ? ok(found.work) : err("not_found");
  };
