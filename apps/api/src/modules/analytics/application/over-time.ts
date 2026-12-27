// The cards about time that the Insights pages share: the month before, what is expected and the
// line day by day, of the money kept (B458, B464) or of a tech's own earnings (B459).
// Spec: agent-os/specs/2026-12-23-0004-owner-insights-api
import { type Cents, DEFAULT_TECH_PERCENT, type OwnerInsights, taxOf } from "@jovi/shared";
import { type JobSplit, pickSplitPercent, splitPartLines } from "../../ledger";
import { addBooked, type MoneyDay } from "../domain/expected";
import { total } from "../domain/numbers";
import { lastDayOf, sameDayBefore } from "../domain/same-day";
import type { OwnerSums } from "./ports";

type MonthSums = Pick<
  OwnerSums,
  "month" | "throughDay" | "isRunning" | "businessPercent" | "booked"
>;
type KeptDay = { day: number; keptCents: number; keptUnknownJobs?: number | undefined };

/** Running totals, day 1 to `throughDay`. A day may have more than one row. */
function runningLine(days: readonly MoneyDay[], throughDay: number): MoneyDay[] {
  let cents = 0;
  return Array.from({ length: throughDay }, (_, index) => {
    const day = index + 1;
    cents += total(
      days.filter((one) => one.day === day),
      (one) => one.cents,
    );
    return { day, cents };
  });
}

/** The quoted price of a booked job, split as a close would now. null: no price. */
function splitOfBooked(
  job: OwnerSums["booked"][number],
  businessPercent: number | null,
): JobSplit | null {
  if (job.quotedPriceCents === null) return null;
  const amount = job.quotedPriceCents as Cents;
  const split = splitPartLines({
    amount,
    // Parts are only known at close.
    parts: [],
    techPercent: pickSplitPercent({
      job: job.jobPercent,
      jobType: job.jobTypePercent,
      tech: job.techPercent,
      business: businessPercent ?? DEFAULT_TECH_PERCENT,
    }),
    sharedTaxCents: job.techSharesTax ? taxOf(amount, job.taxBasisPoints) : 0,
  });
  // The columns only hold valid cents and percents.
  if (!split.ok) throw new Error(`booked job split failed: ${split.error}`);
  return split.value;
}

/**
 * `beforeDays` holds every day of the month before that had a job, also those with no money: none
 * at all means there is no month before to show. `shareOf`: whose part of a booked job to add.
 */
export function moneyOverTime(
  sums: MonthSums & { days: readonly MoneyDay[]; beforeDays: readonly MoneyDay[] },
  shareOf: (split: JobSplit) => Cents,
) {
  const { days, beforeDays, throughDay } = sums;
  const before = beforeDays.length > 0 ? sameDayBefore(sums) : null;
  const added = sums.isRunning
    ? addBooked({
        cents: total(days, (day) => day.cents),
        throughDay,
        lastDay: lastDayOf(sums.month),
        booked: sums.booked.map((job) => {
          const split = splitOfBooked(job, sums.businessPercent);
          return { day: job.day, cents: split && shareOf(split) };
        }),
      })
    : null;
  return {
    before,
    expected: added?.expected ?? null,
    byDay: {
      month: runningLine(days, throughDay),
      booked: added?.bookedLine ?? [],
      before: before ? runningLine(beforeDays, lastDayOf(before.month)) : [],
    },
  };
}

const centsOf = (days: readonly KeptDay[]) =>
  days.map(({ day, keptCents }) => ({ day, cents: keptCents }));
const keptOf = (line: readonly MoneyDay[]) =>
  line.map(({ day, cents }) => ({ day, keptCents: cents }));

/** The money the business keeps, over time. */
export function overTime(
  sums: MonthSums & { days: readonly KeptDay[]; beforeDays: readonly KeptDay[] },
): Pick<OwnerInsights, "expected" | "keptByDay"> & {
  before: ReturnType<typeof sameDayBefore> | null;
} {
  const { before, expected, byDay } = moneyOverTime(
    { ...sums, days: centsOf(sums.days), beforeDays: centsOf(sums.beforeDays) },
    (split) => split.businessShare,
  );
  return {
    before,
    expected: expected && {
      keptCents: expected.cents,
      jobsAdded: expected.jobsAdded,
      jobsWithoutPrice: expected.jobsWithoutPrice,
    },
    keptByDay: {
      month: keptOf(byDay.month),
      booked: keptOf(byDay.booked),
      // A line of only some of its jobs would look like all of them.
      before: sums.beforeDays.some((day) => day.keptUnknownJobs) ? [] : keptOf(byDay.before),
    },
  };
}
