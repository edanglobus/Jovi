// Postgres side of JobWorkRepo: jobs.work_view (migrations 20261214152000, 20261219180000,
// 20261222200000, 20261226030000, 20261226190000), jobs.own_step_times (20270103040000, B903)
// and jobs.own_usual_length (20270106002500, B1024).
import { activeJobStatuses, customFieldListSchema, workContactSchema } from "@jovi/shared";
import { z } from "zod";
import { type Db, utcTime } from "../../../../platform/db";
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
    customer: workContactSchema,
  }),
  z.object({ outcome: z.literal("not_found") }),
]);

const stepTimes = z.array(z.object({ to: z.enum(activeJobStatuses), at: utcTime }));

const usualMinutes = z
  .int()
  .nullish()
  .transform((minutes) => minutes ?? undefined);

export function createJobWorkRepo(db: Db): JobWorkRepo {
  return {
    view: (userId, businessId, jobId) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{
          answer: unknown;
          note: unknown;
          times: unknown;
          usual: unknown;
        }>(
          "select jobs.work_view($1, $2) as answer, jobs.next_time_note($1, $2) as note, jobs.own_step_times($1, $2) as times, jobs.own_usual_length($1, $2) as usual",
          [businessId, jobId],
        );
        const answer = workAnswer.parse(row?.answer);
        if (answer.outcome === "not_found") return answer;
        return {
          outcome: "found",
          work: {
            job: answer.job,
            jobType: { ...answer.job_type, durationMinutes: usualMinutes.parse(row?.usual) },
            customFieldList: answer.custom_field_list,
            isOwnNote: answer.is_own_note,
            customerNotTold: answer.customer_not_told,
            customer: answer.customer,
            nextTimeNote: nextTimeNoteRow.parse(row?.note ?? null),
            stepTimes: stepTimes.parse(row?.times ?? []),
          },
        };
      }),
  };
}
