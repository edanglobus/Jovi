// Postgres side of JobCancelRepo: jobs.cancel_job (migration 20261218190100).
import { z } from "zod";
import type { Db } from "../../../../platform/db";
import type { JobCancelRepo } from "../../application/ports";
import { jobRow } from "./jobs.repo";

const cancelAnswer = z.discriminatedUnion("outcome", [
  z
    .object({
      outcome: z.literal("canceled"),
      job: jobRow,
      tech_notified: z.boolean(),
      offers_notified: z.int().nonnegative(),
    })
    .transform((a) => ({
      outcome: a.outcome,
      job: a.job,
      techNotified: a.tech_notified,
      offersNotified: a.offers_notified,
    })),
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
