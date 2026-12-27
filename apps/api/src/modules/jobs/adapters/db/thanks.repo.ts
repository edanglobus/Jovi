// Postgres side of "Nice work" (B867, migration 20270101100000).
import type { JobThanks, MyThanks } from "@jovi/shared";
import { z } from "zod";
import { type Db, utcTime } from "../../../../platform/db";
import type { ThanksRepo } from "../../application/ports";

/** What jobs.job_thanks answers; the owner's job page reads it with the job. */
export const jobThanksRow = z
  .object({
    jobs_done: z.int().nullable(),
    sent: z
      .object({
        text: z.string().nullable(),
        at: utcTime,
        seen_at: utcTime.nullable(),
        by_name: z.string().nullable(),
        is_mine: z.boolean(),
      })
      .nullable(),
  })
  .transform(
    ({ jobs_done, sent }): JobThanks => ({
      jobsDone: jobs_done,
      sent: sent && {
        text: sent.text,
        at: sent.at,
        seenAt: sent.seen_at,
        byName: sent.by_name,
        isMine: sent.is_mine,
      },
    }),
  )
  .nullable();

const myThanksRow = z
  .object({
    id: z.uuid(),
    text: z.string().nullable(),
    at: utcTime,
    jobs_done: z.int().nullable(),
    by_name: z.string().nullable(),
    job_number: z.int(),
    job_type_name: z.string().nullable(),
  })
  .transform(
    (row): MyThanks => ({
      id: row.id,
      text: row.text,
      at: row.at,
      jobsDone: row.jobs_done,
      byName: row.by_name,
      jobNumber: row.job_number,
      jobTypeName: row.job_type_name,
    }),
  );

const giveAnswer = z.enum(["sent", "not_found", "not_thankable", "already_thanked"]);

export function createThanksRepo(db: Db): ThanksRepo {
  return {
    give: (userId, { businessId, jobId, text }) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select jobs.give_thanks($1, $2, $3) as answer",
          [businessId, jobId, text ?? null],
        );
        return giveAnswer.parse(row?.answer);
      }),
    mine: (userId) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>("select jobs.my_thanks() as answer", []);
        return z.array(myThanksRow).parse(row?.answer);
      }),
    seen: (userId, thanksId) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ seen: boolean }>("select jobs.thanks_seen($1) as seen", [
          thanksId,
        ]);
        return row?.seen === true;
      }),
  };
}
