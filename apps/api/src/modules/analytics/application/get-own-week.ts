// A tech's own week in one business (B459): the database reads their done jobs, this puts them on
// the 7 days and compares with the same days of the week before.
// Spec: agent-os/specs/2026-12-23-0031-tech-pay-days
import { addDays, type OwnWeek, ok, type Result, WEEKDAYS } from "@jovi/shared";
import { lastClosedFirst } from "../domain/in-order";
import { total } from "../domain/numbers";
import { bestEarned } from "../domain/own-pay";
import type { OwnPayRepo, OwnWeekSums } from "./ports";

/** null: no done job in the whole week before. */
function weekBefore({ from, through, beforeDays }: OwnWeekSums): OwnWeek["before"] {
  if (beforeDays.length === 0) return null;
  const throughBefore = addDays(through, -WEEKDAYS);
  const sameDays = beforeDays.filter((one) => one.day <= throughBefore);
  return {
    from: addDays(from, -WEEKDAYS),
    through: throughBefore,
    earningsCents: total(sameDays, (one) => one.earningsCents),
    jobsDone: total(sameDays, (one) => one.jobsDone),
  };
}

function ownWeekOf(sums: OwnWeekSums): OwnWeek {
  const jobs = lastClosedFirst(sums.jobs);
  const days = Array.from({ length: WEEKDAYS }, (_, index) => {
    const day = addDays(sums.from, index);
    const dayJobs = jobs.filter((job) => job.day === day).map(({ day: _, ...job }) => job);
    return { day, earningsCents: total(dayJobs, (job) => job.earningsCents), jobs: dayJobs };
  });
  const best = bestEarned(days.map((one) => ({ ...one, jobsDone: one.jobs.length })));
  return {
    timeZone: sums.timeZone,
    from: sums.from,
    to: sums.to,
    isRunning: sums.isRunning,
    through: sums.through,
    earningsCents: total(days, (one) => one.earningsCents),
    jobsDone: total(days, (one) => one.jobs.length),
    before: weekBefore(sums),
    bestDay: best?.day ?? null,
    days,
  };
}

export const getOwnWeek =
  ({ ownPay }: { ownPay: Pick<OwnPayRepo, "week"> }) =>
  async (
    userId: string,
    ask: { businessId: string; day: string | null },
  ): Promise<Result<OwnWeek, "not_found" | "future_week">> => {
    const read = await ownPay.week(userId, ask);
    return read.ok ? ok(ownWeekOf(read.value)) : read;
  };
