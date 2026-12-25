// Postgres side of OwnPayRepo: analytics.own_month and analytics.own_week (migration 20261223205000).
import { err, ok, ownJobPaySchema } from "@jovi/shared";
import { z } from "zod";
import type { Db } from "../../../../platform/db";
import type { OwnPayRepo } from "../../application/ports";
import { camelKeys } from "./camel-keys";
import { bookedRows, isoTime } from "./owner-insights.repo";

const earned = { earningsCents: z.int(), jobsDone: z.int() };
const closed = { ...earned, jobsCanceled: z.int() };
const ownDays = z.array(z.object({ day: z.int(), ...closed }));
const jobLine = ownJobPaySchema.extend({ closedAt: isoTime });

// Both answers drop any key they do not name, so nothing the functions might add later leaks out.
const monthAnswer = z.discriminatedUnion("outcome", [
  z.object({
    outcome: z.literal("ok"),
    timeZone: z.string(),
    month: z.string(),
    isRunning: z.boolean(),
    throughDay: z.int(),
    techPercent: z.int().nullable(),
    businessPercent: z.int().nullable(),
    techOwns: z.boolean(),
    days: ownDays,
    beforeDays: ownDays,
    months: z.array(z.object({ month: z.string(), ...closed, daysWorked: z.int() })),
    jobTypes: z.array(
      z.object({ jobTypeId: z.uuid(), key: z.string(), name: z.string(), ...earned }),
    ),
    booked: bookedRows,
    jobsEver: z.int(),
    firstJobs: z.array(jobLine),
  }),
  z.object({ outcome: z.enum(["not_found", "future_month"]) }),
]);

const weekAnswer = z.discriminatedUnion("outcome", [
  z.object({
    outcome: z.literal("ok"),
    timeZone: z.string(),
    from: z.iso.date(),
    to: z.iso.date(),
    isRunning: z.boolean(),
    through: z.iso.date(),
    jobs: z.array(jobLine.extend({ day: z.iso.date() })),
    beforeDays: z.array(z.object({ day: z.iso.date(), ...earned })),
  }),
  z.object({ outcome: z.enum(["not_found", "future_week"]) }),
]);

export function createOwnPayRepo(db: Db): OwnPayRepo {
  return {
    month: (userId, { businessId, month }) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select analytics.own_month($1, $2) as answer",
          [businessId, month],
        );
        const answer = monthAnswer.parse(camelKeys(row?.answer));
        return answer.outcome === "ok" ? ok(answer) : err(answer.outcome);
      }),
    week: (userId, { businessId, day }) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select analytics.own_week($1, $2) as answer",
          [businessId, day],
        );
        const answer = weekAnswer.parse(camelKeys(row?.answer));
        return answer.outcome === "ok" ? ok(answer) : err(answer.outcome);
      }),
  };
}
