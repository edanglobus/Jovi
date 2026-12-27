// Postgres side of ReturningCustomersRepo: analytics.returning_customers and analytics.call_again
// (migration 20261223203000).
import { callAgainSchema, err, ok, returningCustomersSchema } from "@jovi/shared";
import { z } from "zod";
import type { Db } from "../../../../platform/db";
import type { ReturningCustomersRepo } from "../../application/ports";
import { camelKeys } from "./camel-keys";
import { bookedRows, isoTime } from "./owner-insights.repo";

const customerDays = z.array(
  z.object({
    day: z.int(),
    cameBack: z.boolean(),
    jobsDone: z.int(),
    chargedCents: z.int(),
    keptCents: z.int(),
    // Left out by a database from before B855.
    keptUnknownJobs: z.int().optional(),
  }),
);
const firstJobs = { firstJobs: z.int(), cameBack: z.int() };

// Both answers drop any key they do not name, so nothing the functions might add later leaks out.
const sumsAnswer = z.object({
  outcome: z.literal("ok"),
  timeZone: z.string(),
  month: z.string(),
  isRunning: z.boolean(),
  throughDay: z.int(),
  businessPercent: z.int().nullable(),
  jobsEver: z.int(),
  days: customerDays,
  beforeDays: customerDays,
  months: returningCustomersSchema.shape.newAndReturning.shape.months,
  booked: bookedRows,
  jobTypes: z.array(
    z
      .object({ jobTypeId: z.uuid(), name: z.string(), ...firstJobs })
      .transform(({ jobTypeId: id, ...row }) => ({ id, ...row })),
  ),
  techs: z.array(
    z
      .object({ techId: z.uuid().nullable(), name: z.string().nullable(), ...firstJobs })
      .transform(({ techId: id, ...row }) => ({ id, ...row })),
  ),
  callAgain: z.int(),
  bestCustomers: z
    .array(
      z.object({
        customerId: z.uuid(),
        name: z.string().nullable(),
        jobsDone: z.int(),
        chargedCents: z.int(),
        lastJobAt: isoTime,
      }),
    )
    .nullable(),
});
const sumsSchema = z.discriminatedUnion("outcome", [
  sumsAnswer,
  z.object({ outcome: z.enum(["not_found", "future_month"]) }),
]);

const callAgainAnswer = z.discriminatedUnion("outcome", [
  z.object({
    outcome: z.literal("ok"),
    timeZone: z.string(),
    total: z.int(),
    customers: z.array(callAgainSchema.shape.customers.element.extend({ lastJobAt: isoTime })),
  }),
  z.object({ outcome: z.literal("not_found") }),
]);

export function createReturningCustomersRepo(db: Db): ReturningCustomersRepo {
  return {
    read: (userId, { businessId, month }) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select analytics.returning_customers($1, $2) as answer",
          [businessId, month],
        );
        const answer = sumsSchema.parse(camelKeys(row?.answer));
        return answer.outcome === "ok" ? ok(answer) : err(answer.outcome);
      }),
    callAgain: (userId, businessId) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select analytics.call_again($1) as answer",
          [businessId],
        );
        const answer = callAgainAnswer.parse(camelKeys(row?.answer));
        if (answer.outcome !== "ok") return err(answer.outcome);
        const { timeZone, total, customers } = answer;
        return ok({ timeZone, total, customers });
      }),
  };
}
