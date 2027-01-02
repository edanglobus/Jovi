// Where the customer came from, filled in while closing a job or after (B1050). The database decides whose job it is.
import { err, type LeadSource, ok, type Result } from "@jovi/shared";
import type { JobSourceRepo } from "./ports";

export const setJobSource =
  ({ sources }: { sources: JobSourceRepo }) =>
  async (
    userId: string,
    job: { businessId: string; jobId: string; leadSource: LeadSource | null },
  ): Promise<Result<null, "not_found">> =>
    (await sources.set(userId, job)) ? ok(null) : err("not_found");
