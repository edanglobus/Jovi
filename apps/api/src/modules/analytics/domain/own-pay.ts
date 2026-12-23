// A tech's own numbers and which day, month or job type is named (B459).
// Spec: agent-os/specs/2026-12-23-0031-tech-pay-days
import type { OwnMonth } from "@jovi/shared";
import { byText, inOrder, mostFirst } from "./in-order";
import { share, total } from "./numbers";
import { bestTime, hasEnoughJobs, NO_JOBS, NOT_ENOUGH_JOBS, type Title } from "./titles";

type OwnNumbers = OwnMonth["numbers"];
/** The numbers that add up; the two averages are made from them. */
export type OwnSums = Omit<OwnNumbers, "averageEarningsCents" | "earningsPerDayCents">;
export type OwnDay = Omit<OwnSums, "daysWorked"> & { day: number };
type PayTypeRow = OwnMonth["jobTypes"]["rows"][number];
export type PayType = Omit<PayTypeRow, "averageEarningsCents" | "isTooFew">;

export const withAverages = <T extends OwnSums>(sums: T) => ({
  ...sums,
  averageEarningsCents: share(sums.earningsCents, sums.jobsDone),
  earningsPerDayCents: share(sums.earningsCents, sums.daysWorked),
});

/** One row per day. A day with only canceled jobs is not a day worked. */
export const ownNumbersOf = (days: readonly OwnDay[]): OwnNumbers =>
  withAverages({
    earningsCents: total(days, (day) => day.earningsCents),
    jobsDone: total(days, (day) => day.jobsDone),
    jobsCanceled: total(days, (day) => day.jobsCanceled),
    daysWorked: days.filter((day) => day.jobsDone > 0).length,
  });

/** The day or month to name the best, by the owner's best month rule. Rows come oldest first. */
export const bestEarned = <T extends { jobsDone: number; earningsCents: number }>(
  rows: readonly T[],
) => bestTime(rows, (row) => row.earningsCents);

export const payTypeRows = (types: readonly PayType[]): PayTypeRow[] =>
  inOrder(
    types.map((type) => ({
      ...type,
      averageEarningsCents: share(type.earningsCents, type.jobsDone) ?? 0,
      isTooFew: !hasEnoughJobs(type),
    })),
    mostFirst((row) => row.averageEarningsCents),
    mostFirst((row) => row.earningsCents),
    byText((row) => row.name),
    byText((row) => row.jobTypeId),
  );

/** Rows: most per job first. null: no type with enough jobs paid above 0. */
export function paysBestTitle(rows: readonly PayTypeRow[]): Title<OwnMonth["jobTypes"]> {
  if (rows.length === 0) return NO_JOBS;
  const best = rows.find((row) => !row.isTooFew);
  if (!best) return NOT_ENOUGH_JOBS;
  const { jobTypeId, averageEarningsCents } = best;
  return averageEarningsCents > 0 ? { kind: "pays_best", jobTypeId, averageEarningsCents } : null;
}
