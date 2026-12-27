// Postgres side of OwnerInsightsRepo: analytics.owner_insights (migration 20261223090000, tax 20261227170000).
import {
  cancelKinds,
  err,
  insightNumbersSchema,
  leadSources,
  ok,
  ownerInsightsSchema,
  paymentMethods,
} from "@jovi/shared";
import { z } from "zod";
import type { Db } from "../../../../platform/db";
import type { OwnerInsightsRepo } from "../../application/ports";
import { camelKeys } from "./camel-keys";

const sums = insightNumbersSchema.omit({ averageCents: true, cancelRateBasisPoints: true });
const daySums = sums.extend({ day: z.int(), keptUnknownJobs: z.int().optional() });
const jobsAndMoney = { jobsDone: z.int(), chargedCents: z.int() };
// keptUnknownJobs is left out by a database from before B855.
const keptMoney = { keptCents: z.int(), keptUnknownJobs: z.int().optional() };

/** A time as Postgres writes it in jsonb, as the contract sends it. */
export const isoTime = z.string().transform((at) => new Date(at).toISOString());

/** Rows of jobs.booked_in as the Insights pages read them. */
export const bookedRows = z.array(
  z.object({
    day: z.int(),
    quotedPriceCents: z.int().nullable(),
    jobPercent: z.int().nullable(),
    jobTypePercent: z.int().nullable(),
    techPercent: z.int().nullable(),
    // Left out by a database from before B721.
    taxBasisPoints: z.int().nullish(),
    techSharesTax: z.boolean().optional(),
  }),
);

// Drops any key it does not name, so nothing the function might add later leaks out.
const sumsAnswer = z.object({
  outcome: z.literal("ok"),
  timeZone: z.string(),
  month: z.string(),
  isRunning: z.boolean(),
  throughDay: z.int(),
  businessPercent: z.int().nullable(),
  tech: ownerInsightsSchema.shape.tech,
  days: z.array(daySums),
  beforeDays: z.array(daySums),
  months: z.array(sums.extend({ month: z.string(), keptUnknownJobs: z.int().optional() })),
  jobTypes: z.array(
    z.object({
      jobTypeId: z.uuid(),
      name: z.string(),
      ...jobsAndMoney,
      ...keptMoney,
      othersJobsDone: z.int(),
      othersChargedCents: z.int(),
    }),
  ),
  techs: z.array(sums.extend({ techId: z.uuid().nullable(), name: z.string().nullable() })),
  busy: z.array(
    z.object({ weekday: z.int(), startHour: z.int(), jobs: z.int(), jobsInMonth: z.int() }),
  ),
  gotAway: z.array(
    z.object({
      reason: z.enum(cancelKinds).exclude(["made_by_mistake"]),
      jobs: z.int(),
      quotedCents: z.int(),
      jobsWithoutPrice: z.int(),
    }),
  ),
  areas: z.array(z.object({ area: z.string().nullable(), ...jobsAndMoney, ...keptMoney })),
  leadSources: z.array(z.object({ leadSource: z.enum(leadSources).nullable(), ...jobsAndMoney })),
  payments: z.array(
    z.object({
      method: z.enum(paymentMethods).nullable(),
      paidTo: z.enum(["tech", "business"]).nullable(),
      ...jobsAndMoney,
    }),
  ),
  booked: bookedRows,
  taxToHandOverCents: ownerInsightsSchema.shape.taxToHandOverCents,
  // Left out by a database from before B855.
  keptUnknownJobs: z.int().optional(),
  jobsEver: z.int(),
  firstJobs: z.array(
    z.object({
      jobId: z.uuid(),
      jobTypeName: z.string(),
      techId: z.uuid().nullable(),
      techName: z.string().nullable(),
      closedAt: isoTime,
      chargedCents: z.int(),
      keptCents: z.int(),
      keptUnknown: z.boolean().optional(),
    }),
  ),
});

const answerSchema = z.discriminatedUnion("outcome", [
  sumsAnswer,
  z.object({ outcome: z.enum(["not_found", "future_month"]) }),
]);

export function createOwnerInsightsRepo(db: Db): OwnerInsightsRepo {
  return {
    read: (userId, { businessId, month, techId }) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select analytics.owner_insights($1, $2, $3) as answer",
          [businessId, month, techId],
        );
        const answer = answerSchema.parse(camelKeys(row?.answer));
        return answer.outcome === "ok" ? ok(answer) : err(answer.outcome);
      }),
  };
}
