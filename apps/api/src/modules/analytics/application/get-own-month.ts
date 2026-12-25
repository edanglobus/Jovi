// A tech's own month in one business (B459): the database adds up their jobs, this fills the empty
// days, orders the rows, picks what is named and adds what booked jobs should bring.
// Spec: agent-os/specs/2026-12-23-0031-tech-pay-days
import {
  DEFAULT_TECH_PERCENT,
  MIN_JOBS_FOR_CHARTS,
  type OwnMonth,
  ok,
  type Result,
} from "@jovi/shared";
import { pickSplitPercent } from "../../ledger";
import type { MoneyDay } from "../domain/expected";
import { byText, inOrder, lastClosedFirst } from "../domain/in-order";
import {
  bestEarned,
  type OwnDay,
  ownNumbersOf,
  paysBestTitle,
  payTypeRows,
  withAverages,
} from "../domain/own-pay";
import { moneyOverTime } from "./over-time";
import type { OwnMonthSums, OwnPayRepo } from "./ports";

const centsOf = (days: readonly OwnDay[]) =>
  days.map(({ day, earningsCents }) => ({ day, cents: earningsCents }));
const earnedOf = (line: readonly MoneyDay[]) =>
  line.map(({ day, cents }) => ({ day, earningsCents: cents }));

function daysCard({ days, throughDay }: OwnMonthSums): OwnMonth["days"] {
  const rows = Array.from({ length: throughDay }, (_, index) => {
    const day = index + 1;
    const worked = days.find((one) => one.day === day);
    return { day, earningsCents: worked?.earningsCents ?? 0, jobsDone: worked?.jobsDone ?? 0 };
  });
  return { bestDay: bestEarned(rows)?.day ?? null, rows };
}

function ownMonthOf(sums: OwnMonthSums): OwnMonth {
  const { before, expected, byDay } = moneyOverTime(
    { ...sums, days: centsOf(sums.days), beforeDays: centsOf(sums.beforeDays) },
    (split) => split.techShare,
  );
  const typeRows = payTypeRows(sums.jobTypes);
  const months = inOrder(
    sums.months,
    byText((row) => row.month),
  ).map(withAverages);
  return {
    timeZone: sums.timeZone,
    month: sums.month,
    isRunning: sums.isRunning,
    throughDay: sums.throughDay,
    techPercent: pickSplitPercent({
      tech: sums.techPercent,
      business: sums.businessPercent ?? DEFAULT_TECH_PERCENT,
      techOwns: sums.techOwns,
    }),
    numbers: ownNumbersOf(sums.days),
    before: before && {
      ...before,
      numbers: ownNumbersOf(sums.beforeDays.filter((one) => one.day <= before.throughDay)),
    },
    expected: expected && {
      earningsCents: expected.cents,
      jobsAdded: expected.jobsAdded,
      jobsWithoutPrice: expected.jobsWithoutPrice,
    },
    earningsByDay: {
      month: earnedOf(byDay.month),
      booked: earnedOf(byDay.booked),
      before: earnedOf(byDay.before),
    },
    days: daysCard(sums),
    jobTypes: { title: paysBestTitle(typeRows), rows: typeRows },
    months,
    bestMonth: bestEarned(months)?.month ?? null,
    firstJobs:
      sums.jobsEver < MIN_JOBS_FOR_CHARTS
        ? {
            jobsToGo: MIN_JOBS_FOR_CHARTS - sums.jobsEver,
            jobs: lastClosedFirst(sums.firstJobs),
          }
        : null,
  };
}

export const getOwnMonth =
  ({ ownPay }: { ownPay: Pick<OwnPayRepo, "month"> }) =>
  async (
    userId: string,
    ask: { businessId: string; month: string | null },
  ): Promise<Result<OwnMonth, "not_found" | "future_month">> => {
    const read = await ownPay.month(userId, ask);
    return read.ok ? ok(ownMonthOf(read.value)) : read;
  };
