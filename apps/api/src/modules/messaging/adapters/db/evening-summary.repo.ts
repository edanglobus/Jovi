// Postgres side of EveningSummaryRepo: messaging.evening_summary (migration 20261220180100,
// B294). Runs with no caller: the queue worker.
import { centsSchema, paymentMethods } from "@jovi/shared";
import { z } from "zod";
import type { Db } from "../../../../platform/db";
import type { EveningSummaryAnswer, EveningSummaryRepo } from "../../application/ports";
import { sentRow } from "./notifications.repo";

const daySummary = z
  .object({
    day: z.iso.date(),
    jobs_done: z.int(),
    money_in: z.array(z.object({ method: z.enum(paymentMethods), cents: centsSchema })),
    open: z.int(),
    stuck: z.int(),
  })
  .transform((s) => ({
    day: s.day,
    jobsDone: s.jobs_done,
    moneyIn: s.money_in,
    open: s.open,
    stuck: s.stuck,
  }));

const eveningSummaryAnswer: z.ZodType<EveningSummaryAnswer, unknown> = z.discriminatedUnion(
  "outcome",
  [
    z.object({
      outcome: z.literal("ok"),
      businessName: z.string(),
      summary: daySummary,
      notifications: z.array(sentRow),
    }),
    z.object({
      outcome: z.literal("skipped"),
      reason: z.enum(["already_sent", "too_late", "not_due", "not_found"]),
    }),
  ],
);

export function createEveningSummaryRepo(db: Db): EveningSummaryRepo {
  return {
    send: (businessId, day) =>
      db.asSystem(async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select messaging.evening_summary($1, $2) as answer",
          [businessId, day],
        );
        return eveningSummaryAnswer.parse(row?.answer);
      }),
  };
}
