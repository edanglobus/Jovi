// Postgres side of StuckJobRepo: messaging.alert_stuck_job (migration 20261219182300, B201).
// Runs with no caller: the queue worker.
import { z } from "zod";
import type { Db } from "../../../../platform/db";
import type { StuckJobAnswer, StuckJobRepo } from "../../application/ports";

const stuckJobAnswer: z.ZodType<StuckJobAnswer> = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("ok"), notifications: z.number().int() }),
  z.object({ outcome: z.literal("skipped"), reason: z.literal("not_stuck") }),
]);

export function createStuckJobRepo(db: Db): StuckJobRepo {
  return {
    alert: (businessId, jobId) =>
      db.asSystem(async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select messaging.alert_stuck_job($1, $2) as answer",
          [businessId, jobId],
        );
        return stuckJobAnswer.parse(row?.answer);
      }),
  };
}
