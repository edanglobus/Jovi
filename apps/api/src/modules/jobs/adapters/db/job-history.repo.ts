// Postgres side of JobHistoryRepo: jobs.job_history (migration 20270103010000, B901).
import { jobStatuses } from "@jovi/shared";
import { z } from "zod";
import { type Db, utcTime } from "../../../../platform/db";
import type { JobHistoryRepo } from "../../application/ports";

const historyAnswer = z.discriminatedUnion("outcome", [
  z.object({
    outcome: z.literal("found"),
    events: z.array(
      z
        .object({ at: utcTime, to: z.enum(jobStatuses), by_name: z.string().nullable() })
        .transform(({ at, to, by_name }) => ({ at, to, byName: by_name })),
    ),
  }),
  z.object({ outcome: z.literal("not_found") }),
]);

export function createJobHistoryRepo(db: Db): JobHistoryRepo {
  return {
    read: (userId, businessId, jobId) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select jobs.job_history($1, $2) as answer",
          [businessId, jobId],
        );
        const answer = historyAnswer.parse(row?.answer);
        return answer.outcome === "found" ? answer.events : null;
      }),
  };
}
