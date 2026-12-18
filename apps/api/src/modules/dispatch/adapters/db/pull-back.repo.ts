// Postgres side of PullBackRepo: dispatch.pull_back_job (migration 20261218160000). A job_changed
// push for a tech who had taken the job waits in the outbox, written in the same transaction.
import { z } from "zod";
import type { Db } from "../../../../platform/db";
import { jobRow } from "../../../jobs";
import type { PullBackOutcome, PullBackRepo } from "../../application/ports";

const pullBackAnswer = z.discriminatedUnion("outcome", [
  z
    .object({
      outcome: z.enum(["pulled_back", "unchanged"]),
      job: jobRow,
      tech_notified: z.boolean(),
    })
    .transform((a) => ({ outcome: a.outcome, job: a.job, techNotified: a.tech_notified })),
  z.object({ outcome: z.enum(["not_found", "illegal"]) }),
]);

export function createPullBackRepo(db: Db): PullBackRepo {
  return {
    pullBack: (userId, request): Promise<PullBackOutcome> =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select dispatch.pull_back_job($1, $2) as answer",
          [request.businessId, request.jobId],
        );
        return pullBackAnswer.parse(row?.answer);
      }),
  };
}
