// Postgres side of JobAddedRepo: messaging.tell_job_added (migration 20261223213300, B435).
// Runs with no caller: the queue worker.
import { z } from "zod";
import type { Db } from "../../../../platform/db";
import type { JobAddedAnswer, JobAddedRepo } from "../../application/ports";

const jobAddedAnswer: z.ZodType<JobAddedAnswer> = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("ok"), notifications: z.number().int() }),
  z.object({ outcome: z.literal("skipped"), reason: z.literal("gone") }),
]);

export function createJobAddedRepo(db: Db): JobAddedRepo {
  return {
    tell: (businessId, jobId) =>
      db.asSystem(async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select messaging.tell_job_added($1, $2) as answer",
          [businessId, jobId],
        );
        return jobAddedAnswer.parse(row?.answer);
      }),
  };
}
