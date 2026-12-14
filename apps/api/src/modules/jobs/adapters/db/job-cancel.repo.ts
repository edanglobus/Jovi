// Postgres side of JobCancelRepo: jobs.cancel_job (migration 20261214142000).
import { z } from "zod";
import type { Db } from "../../../../platform/db";
import type { JobCancelRepo } from "../../application/ports";
import { jobRow } from "./jobs.repo";

const cancelAnswer = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("canceled"), job: jobRow }),
  z.object({ outcome: z.enum(["illegal", "not_found"]) }),
]);

export function createJobCancelRepo(db: Db): JobCancelRepo {
  return {
    cancel: (userId, businessId, jobId, reason) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select jobs.cancel_job($1, $2, $3) as answer",
          [businessId, jobId, reason],
        );
        return cancelAnswer.parse(row?.answer);
      }),
  };
}
