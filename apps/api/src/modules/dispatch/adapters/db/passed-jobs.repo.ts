// Postgres side of PassedJobsRepo: dispatch.look_at_pass, take_pass and taken_pass (migration
// 20261229130000), with the Idempotency-Key claimed in the write's own transaction.
import { err, jobNumberSchema, ok, type PassedJobPreview } from "@jovi/shared";
import { z } from "zod";
import { type Db, type Query, utcTime } from "../../../../platform/db";
import { onceAsCaller, Refused } from "../../../../platform/idempotency";
import {
  type PassedJobsRepo,
  passCodeRefusals,
  type TakenPass,
  type TakePassRefusal,
  takePassRefusals,
} from "../../application/ports";

const lookAnswer = z.union([
  z
    .object({
      outcome: z.literal("found"),
      from: z.string(),
      job_type: z.string(),
      city: z.string().nullable(),
      starts_at: utcTime.nullable(),
      time_zone: z.string(),
      share_percent: z.int(),
      businesses: z.array(z.object({ id: z.uuid(), name: z.string() })),
    })
    .transform((a): { outcome: "found"; job: PassedJobPreview } => ({
      outcome: "found",
      job: {
        from: { name: a.from },
        jobType: a.job_type,
        city: a.city,
        startsAt: a.starts_at,
        timeZone: a.time_zone,
        sharePercent: a.share_percent,
        businesses: a.businesses,
      },
    })),
  z.object({ outcome: z.enum(passCodeRefusals) }),
]);

const takeAnswer = z.union([
  z.object({
    outcome: z.literal("taken"),
    job: z
      .object({ id: z.uuid(), number: jobNumberSchema, business_id: z.uuid() })
      .transform((j): TakenPass => ({ id: j.id, number: j.number, businessId: j.business_id })),
  }),
  z.object({ outcome: z.enum(takePassRefusals) }),
]);

/** Only the id of the copy is stored with the key. */
const storedAnswer = z.object({ jobId: z.uuid() });

export function createPassedJobsRepo(db: Db): PassedJobsRepo {
  /** A refusal rolls everything back, the claim of the key too. */
  const taken = async (query: Query, sql: string, params: string[]): Promise<TakenPass> => {
    const [row] = await query<{ answer: unknown }>(`select ${sql} as answer`, params);
    const answer = takeAnswer.parse(row?.answer);
    if (answer.outcome !== "taken") throw new Refused(answer.outcome);
    return answer.job;
  };

  return {
    look: async (userId, codeHash) => {
      const [row] = await db.asCaller(userId, (query) =>
        query<{ answer: unknown }>("select dispatch.look_at_pass(decode($1, 'hex')) as answer", [
          codeHash,
        ]),
      );
      const answer = lookAnswer.parse(row?.answer);
      return answer.outcome === "found" ? ok(answer.job) : err(answer.outcome);
    },
    take: async (userId, { businessId, codeHash }, once) => {
      // Beside the stored answer, which keeps only the id.
      const answer: { job?: TakenPass } = {};
      const keep = (job: TakenPass) => {
        answer.job = job;
        return { jobId: job.id };
      };
      const done = await onceAsCaller<{ jobId: string }, TakePassRefusal>(
        db,
        userId,
        { businessId, ...once },
        {
          work: async (query) =>
            keep(
              await taken(query, "dispatch.take_pass($1, decode($2, 'hex'))", [
                businessId,
                codeHash,
              ]),
            ),
          readAgain: async (query, stored) =>
            keep(
              await taken(query, "dispatch.taken_pass($1, $2)", [
                businessId,
                storedAnswer.parse(stored).jobId,
              ]),
            ),
        },
      );
      if (!done.ok) return done;
      if (!answer.job) throw new Error("A taken job has no answer");
      return ok(answer.job);
    },
  };
}
