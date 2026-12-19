// Postgres side of CanceledJobRepo: jobs.canceled_view (B244). Never logs the reason (ADR 0011).
import { type CanceledJob, jobNumberSchema } from "@jovi/shared";
import { z } from "zod";
import { type Db, utcTime as utc } from "../../../../platform/db";
import type { CanceledJobRepo } from "../../application/ports";

const canceledAnswer = z.discriminatedUnion("outcome", [
  z.object({
    outcome: z.literal("found"),
    canceled_job: z
      .object({
        id: z.uuid(),
        number: jobNumberSchema,
        business_name: z.string(),
        job_type: z.object({ name: z.string(), icon: z.string() }),
        start: utc,
        canceled_at: utc,
        reason: z.string().nullable(),
      })
      .transform(
        (c): CanceledJob => ({
          id: c.id,
          number: c.number,
          businessName: c.business_name,
          jobType: c.job_type,
          start: c.start,
          canceledAt: c.canceled_at,
          reason: c.reason,
        }),
      ),
  }),
  z.object({ outcome: z.literal("not_found") }),
]);

export function createCanceledJobRepo(db: Db): CanceledJobRepo {
  return {
    view: (userId, businessId, jobId) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select jobs.canceled_view($1, $2) as answer",
          [businessId, jobId],
        );
        const answer = canceledAnswer.parse(row?.answer);
        if (answer.outcome === "not_found") return answer;
        return { outcome: "found", canceledJob: answer.canceled_job };
      }),
  };
}
