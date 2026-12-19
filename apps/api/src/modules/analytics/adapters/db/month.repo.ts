// Postgres side of MonthNumbersRepo: analytics.month_numbers (migrations 20261214203500,
// 20261215003000). Its goal_cents key (B159) is dropped here: the goal is gone (B236).
// Since B177 (20261215230000) current and previous come from the analytics.monthly_stats summary.
import { type MonthInsights, type MonthNumbers, type MyMonth, monthScopes } from "@jovi/shared";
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

const myMonthRow = z
  .object({
    average_earnings_cents: z.int().nullable(),
    best_days: z.array(z.int()).length(7),
    by_job_type: z.array(
      z.object({ job_type_id: z.uuid(), name: z.string(), earnings_cents: z.int() }),
    ),
  })
  .transform(
    (r): MyMonth => ({
      averageEarningsCents: r.average_earnings_cents,
      bestDays: r.best_days,
      byJobType: r.by_job_type.map((t) => ({
        jobTypeId: t.job_type_id,
        name: t.name,
        earningsCents: t.earnings_cents,
      })),
    }),
  );

const monthAnswer = z
  .object({
    time_zone: z.string(),
    month: z.string(),
    scope: z.enum(monthScopes),
    current: numbersRow,
    previous: numbersRow,
    my_month: myMonthRow.nullable(),
  })
  .transform(
    (a): MonthInsights => ({
      timeZone: a.time_zone,
      month: a.month,
      scope: a.scope,
      current: a.current,
      previous: a.previous,
      myMonth: a.my_month,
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
