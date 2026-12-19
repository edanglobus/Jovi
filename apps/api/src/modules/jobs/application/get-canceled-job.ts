// The tech's own job the owner canceled (B244). The database decides what they may see.
import { type CanceledJob, err, ok, type Result } from "@jovi/shared";
import type { CanceledJobRepo } from "./ports";

export const getCanceledJob =
  ({ canceled }: { canceled: CanceledJobRepo }) =>
  async (
    userId: string,
    businessId: string,
    jobId: string,
  ): Promise<Result<CanceledJob, "not_found">> => {
    const found = await canceled.view(userId, businessId, jobId);
    return found.outcome === "found" ? ok(found.canceledJob) : err("not_found");
  };
