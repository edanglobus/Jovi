// Postgres side of JobWorkRepo: jobs.work_view (migration 20261214152000).
import { workContactSchema } from "@jovi/shared";
import { z } from "zod";
import type { Db } from "../../../../platform/db";
import type { JobWorkRepo } from "../../application/ports";
import { jobRow } from "./jobs.repo";

const workAnswer = z.discriminatedUnion("outcome", [
  z.object({
    outcome: z.literal("found"),
    job: jobRow,
    job_type: z.object({ name: z.string(), icon: z.string() }),
    customer: workContactSchema,
  }),
  z.object({ outcome: z.literal("not_found") }),
]);

export function createJobWorkRepo(db: Db): JobWorkRepo {
  return {
    view: (userId, businessId, jobId) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>("select jobs.work_view($1, $2) as answer", [
          businessId,
          jobId,
        ]);
        const answer = workAnswer.parse(row?.answer);
        if (answer.outcome === "not_found") return answer;
        return {
          outcome: "found",
          work: { job: answer.job, jobType: answer.job_type, customer: answer.customer },
        };
      }),
  };
}
