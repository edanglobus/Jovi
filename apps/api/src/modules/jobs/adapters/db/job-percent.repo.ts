// Postgres side of JobPercentRepo: jobs.set_job_percent (migration 20261215073000).
import { z } from "zod";
import type { Db } from "../../../../platform/db";
import type { JobPercentOutcome, JobPercentRepo } from "../../application/ports";

const setAnswer = z.discriminatedUnion("outcome", [
  z
    .object({
      outcome: z.literal("changed"),
      business_id: z.uuid(),
      job_id: z.uuid(),
      job_percent: z.int().nullable(),
    })
    .transform(
      (v): JobPercentOutcome => ({
        outcome: "changed",
        percent: { businessId: v.business_id, jobId: v.job_id, jobPercent: v.job_percent },
      }),
    ),
  z.object({ outcome: z.enum(["not_found", "illegal", "invalid_percent"]) }),
]);

export function createJobPercentRepo(db: Db): JobPercentRepo {
  return {
    set: (userId, businessId, jobId, jobPercent) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select jobs.set_job_percent($1, $2, $3::smallint) as answer",
          [businessId, jobId, jobPercent],
        );
        return setAnswer.parse(row?.answer);
      }),
  };
}
