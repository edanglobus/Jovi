// Postgres side of TakeBackRepo: dispatch.take_back_job (migration 20261215203000). The
// job_changed push waits in the outbox, written in the same transaction.
import { z } from "zod";
import type { Db } from "../../../../platform/db";
import { jobRow } from "../../../jobs";
import type { TakeBackOutcome, TakeBackRepo } from "../../application/ports";

const takeBackAnswer = z.discriminatedUnion("outcome", [
  z
    .object({
      outcome: z.enum(["taken_back", "unchanged"]),
      job: jobRow,
      tech_notified: z.boolean(),
    })
    .transform((a) => ({ outcome: a.outcome, job: a.job, techNotified: a.tech_notified })),
  z
    .object({ outcome: z.literal("tech_busy"), busy_job_ids: z.array(z.uuid()) })
    .transform((a) => ({ outcome: a.outcome, busyJobIds: a.busy_job_ids })),
  z.object({ outcome: z.enum(["not_found", "illegal", "bad_tech"]) }),
]);

export function createTakeBackRepo(db: Db): TakeBackRepo {
  return {
    takeBack: (userId, request): Promise<TakeBackOutcome> =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select dispatch.take_back_job($1, $2, $3, $4) as answer",
          [request.businessId, request.jobId, request.techId, request.allowOverlap],
        );
        return takeBackAnswer.parse(row?.answer);
      }),
  };
}
