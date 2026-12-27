// Postgres side of JobWorkRepo: jobs.work_view (migrations 20261214152000, 20261219180000,
// 20261222200000, 20261226030000, 20261226190000, 20270102020000).
import { customFieldListSchema, workContactSchema } from "@jovi/shared";
import { z } from "zod";
import type { Db } from "../../../../platform/db";
import type { JobWorkRepo } from "../../application/ports";
import { jobRow } from "./jobs.repo";
import { nextTimeNoteRow } from "./next-time-notes.repo";

const workAnswer = z.discriminatedUnion("outcome", [
  z.object({
    outcome: z.literal("found"),
    job: jobRow,
    job_type: z.object({ name: z.string(), icon: z.string() }),
    custom_field_list: customFieldListSchema,
    is_own_note: z.boolean(),
    customer_not_told: z.boolean(),
    will_tell_customer: z.boolean(),
    customer: workContactSchema,
  }),
  z.object({ outcome: z.literal("not_found") }),
]);

export function createJobWorkRepo(db: Db): JobWorkRepo {
  return {
    view: (userId, businessId, jobId) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown; note: unknown }>(
          "select jobs.work_view($1, $2) as answer, jobs.next_time_note($1, $2) as note",
          [businessId, jobId],
        );
        const answer = workAnswer.parse(row?.answer);
        if (answer.outcome === "not_found") return answer;
        return {
          outcome: "found",
          work: {
            job: answer.job,
            jobType: answer.job_type,
            customFieldList: answer.custom_field_list,
            isOwnNote: answer.is_own_note,
            customerNotTold: answer.customer_not_told,
            willTellCustomer: answer.will_tell_customer,
            customer: answer.customer,
            nextTimeNote: nextTimeNoteRow.parse(row?.note ?? null),
          },
        };
      }),
  };
}
