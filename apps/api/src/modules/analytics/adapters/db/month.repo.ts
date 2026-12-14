// Postgres side of MonthNumbersRepo: analytics.month_numbers (migration 20261214203500).
import { type MonthInsights, type MonthNumbers, monthScopes } from "@jovi/shared";
import { z } from "zod";
import type { Db } from "../../../../platform/db";
import type { MonthNumbersRepo } from "../../application/ports";

const numbersRow = z
  .object({
    revenue_cents: z.int(),
    jobs_done: z.int(),
    jobs_canceled: z.int(),
    average_cents: z.int().nullable(),
    cancel_rate_basis_points: z.int().nullable(),
    business_profit_cents: z.int().nullable(),
    earnings_cents: z.int().nullable(),
  })
  .transform(
    (r): MonthNumbers => ({
      revenueCents: r.revenue_cents,
      jobsDone: r.jobs_done,
      jobsCanceled: r.jobs_canceled,
      averageCents: r.average_cents,
      cancelRateBasisPoints: r.cancel_rate_basis_points,
      businessProfitCents: r.business_profit_cents,
      earningsCents: r.earnings_cents,
    }),
  );

const monthAnswer = z
  .object({
    time_zone: z.string(),
    month: z.string(),
    scope: z.enum(monthScopes),
    current: numbersRow,
    previous: numbersRow,
  })
  .transform(
    (a): MonthInsights => ({
      timeZone: a.time_zone,
      month: a.month,
      scope: a.scope,
      current: a.current,
      previous: a.previous,
    }),
  );

export function createMonthNumbersRepo(db: Db): MonthNumbersRepo {
  return {
    read: (userId, businessId, month) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select analytics.month_numbers($1, $2) as answer",
          [businessId, month],
        );
        return monthAnswer.parse(row?.answer);
      }),
  };
}
