// Adding up the owner's numbers and the rates made from them (B458).
// Spec: agent-os/specs/2026-12-23-0004-owner-insights-api
import type { InsightNumbers } from "@jovi/shared";

/** The numbers that add up; averageCents and cancelRateBasisPoints are made from them. */
export type Sums = Omit<InsightNumbers, "averageCents" | "cancelRateBasisPoints">;

export const total = <T>(rows: readonly T[], value: (row: T) => number) =>
  rows.reduce((sum, row) => sum + value(row), 0);

/** part / count, half up; null when there is nothing to divide by. */
export const share = (part: number, count: number) => (count > 0 ? Math.round(part / count) : null);

export function numbersOf(rows: readonly Sums[]): InsightNumbers {
  const chargedCents = total(rows, (row) => row.chargedCents);
  const jobsDone = total(rows, (row) => row.jobsDone);
  const jobsCanceled = total(rows, (row) => row.jobsCanceled);
  return {
    chargedCents,
    keptCents: total(rows, (row) => row.keptCents),
    techPayCents: total(rows, (row) => row.techPayCents),
    partsCents: total(rows, (row) => row.partsCents),
    jobsDone,
    jobsCanceled,
    averageCents: share(chargedCents, jobsDone),
    cancelRateBasisPoints: share(jobsCanceled * 10_000, jobsDone + jobsCanceled),
  };
}
