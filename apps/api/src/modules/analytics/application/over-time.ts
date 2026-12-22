// The cards about time that the Insights pages share: the month before, what is expected and the
// kept line (B458), of every job or only of past customers' jobs (B464).
// Spec: agent-os/specs/2026-12-23-0004-owner-insights-api
import { type Cents, DEFAULT_TECH_PERCENT, type OwnerInsights } from "@jovi/shared";
import { pickSplitPercent, splitJob } from "../../ledger";
import { addBooked } from "../domain/expected";
import { total } from "../domain/numbers";
import { lastDayOf, sameDayBefore } from "../domain/same-day";
import type { OwnerSums } from "./ports";

type KeptDay = { day: number; keptCents: number };

/** Running totals of the money kept, day 1 to `throughDay`. A day may have more than one row. */
function keptLine(days: readonly KeptDay[], throughDay: number) {
  let keptCents = 0;
  return Array.from({ length: throughDay }, (_, index) => {
    const day = index + 1;
    keptCents += total(
      days.filter((one) => one.day === day),
      (one) => one.keptCents,
    );
    return { day, keptCents };
  });
}

/** What the business keeps of a booked job: its quoted price less the pay a close would give now. */
function keptOfBooked(
  job: OwnerSums["booked"][number],
  businessPercent: number | null,
): number | null {
  if (job.quotedPriceCents === null) return null;
  const split = splitJob({
    amount: job.quotedPriceCents as Cents,
    // Parts are only known at close.
    partsCents: 0 as Cents,
    partsPaidBy: "business",
    techPercent: pickSplitPercent({
      job: job.jobPercent,
      jobType: job.jobTypePercent,
      tech: job.techPercent,
      business: businessPercent ?? DEFAULT_TECH_PERCENT,
    }),
  });
  // The columns only hold valid cents and percents.
  if (!split.ok) throw new Error(`booked job split failed: ${split.error}`);
  return split.value.businessShare;
}

/**
 * `beforeDays` holds every day of the month before that had a job, also those that kept nothing:
 * none at all means there is no month before to show.
 */
export function overTime(
  sums: Pick<OwnerSums, "month" | "throughDay" | "isRunning" | "businessPercent" | "booked"> & {
    days: readonly KeptDay[];
    beforeDays: readonly KeptDay[];
  },
): Pick<OwnerInsights, "expected" | "keptByDay"> & {
  before: ReturnType<typeof sameDayBefore> | null;
} {
  const { days, beforeDays, throughDay } = sums;
  const before = beforeDays.length > 0 ? sameDayBefore(sums) : null;
  const added = sums.isRunning
    ? addBooked({
        keptCents: total(days, (day) => day.keptCents),
        throughDay,
        lastDay: lastDayOf(sums.month),
        booked: sums.booked.map((job) => ({
          day: job.day,
          keptCents: keptOfBooked(job, sums.businessPercent),
        })),
      })
    : null;
  return {
    before,
    expected: added?.expected ?? null,
    keptByDay: {
      month: keptLine(days, throughDay),
      booked: added?.bookedLine ?? [],
      before: before ? keptLine(beforeDays, lastDayOf(before.month)) : [],
    },
  };
}
