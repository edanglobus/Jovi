// What happened to one job, newest first (B901).
import { err, type JobHistoryEvent, ok, type Result } from "@jovi/shared";
import type { JobHistoryRepo } from "./ports";

export const getJobHistory =
  ({ histories }: { histories: JobHistoryRepo }) =>
  async (
    userId: string,
    businessId: string,
    jobId: string,
  ): Promise<Result<JobHistoryEvent[], "not_found">> => {
    const events = await histories.read(userId, businessId, jobId);
    return events ? ok(events) : err("not_found");
  };
