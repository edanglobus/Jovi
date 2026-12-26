// Postgres side of JobNowRepo: jobs.do_job_now (B764).
import { z } from "zod";
import type { Db } from "../../../../platform/db";
import type { JobNowRepo } from "../../application/ports";

const nowAnswer = z.discriminatedUnion("outcome", [
  z
    .object({ outcome: z.literal("saved"), tech_notified: z.boolean() })
    .transform((a) => ({ outcome: a.outcome, techNotified: a.tech_notified })),
  z.object({ outcome: z.enum(["illegal", "job_tech_changed", "not_found"]) }),
  z
    .object({ outcome: z.literal("tech_busy"), busy_job_ids: z.array(z.uuid()) })
    .transform((a) => ({ outcome: a.outcome, busyJobIds: a.busy_job_ids })),
]);

export function createJobNowRepo(db: Db): JobNowRepo {
  return {
    doNow: (userId, { businessId, jobId, techId, allowOverlap }) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select jobs.do_job_now($1, $2, $3, $4) as answer",
          [businessId, jobId, techId, allowOverlap],
        );
        return nowAnswer.parse(row?.answer);
      }),
  };
}
