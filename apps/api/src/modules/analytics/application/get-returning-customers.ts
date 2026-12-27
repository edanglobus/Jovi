// The "Customers who come back" page (B464): the database counts the jobs, this adds them up, orders
// the rows, picks the titles and adds what booked jobs should bring.
// Spec: agent-os/specs/2026-12-23-0007-returning-customers-api
import {
  COME_BACK_MONTHS,
  COME_BACK_RATE_MONTHS,
  type CustomerNumbers,
  MIN_JOBS_FOR_CHARTS,
  MIN_JOBS_TO_NAME,
  ok,
  type Result,
  type ReturningCustomers,
} from "@jovi/shared";
import { comeBackRows, jobTypesTitle, rateOf, shareTitle, techsTitle } from "../domain/came-back";
import { share, total } from "../domain/numbers";
import { monthsBack } from "../domain/same-day";
import { NO_JOBS, NOT_ENOUGH_JOBS } from "../domain/titles";
import { overTime } from "./over-time";
import type { ReturningCustomersRepo, ReturningSums } from "./ports";

type CustomerDays = ReturningSums["days"];

function numbersOf(days: CustomerDays): CustomerNumbers {
  const jobsDone = total(days, (day) => day.jobsDone);
  const chargedCents = total(days, (day) => day.chargedCents);
  const keptUnknownJobs = total(days, (day) => day.keptUnknownJobs ?? 0);
  return {
    jobsDone,
    chargedCents,
    keptCents: total(days, (day) => day.keptCents),
    ...(keptUnknownJobs > 0 && { keptUnknownJobs }),
    averageCents: share(chargedCents, jobsDone),
  };
}

const newAndReturning = (days: CustomerDays): ReturningCustomers["numbers"] => ({
  cameBack: numbersOf(days.filter((day) => day.cameBack)),
  new: numbersOf(days.filter((day) => !day.cameBack)),
});

const jobsOf = ({ cameBack, new: isNew }: ReturningCustomers["numbers"]) => ({
  cameBack: cameBack.jobsDone,
  new: isNew.jobsDone,
});

/** Only past customers' money; a day with only new jobs stays, so its month still counts. */
const keptFromPast = (days: CustomerDays) =>
  days.map(({ day, cameBack, keptCents, keptUnknownJobs }) => ({
    day,
    keptCents: cameBack ? keptCents : 0,
    keptUnknownJobs: cameBack ? keptUnknownJobs : 0,
  }));

const countsOf = ({
  firstJobs,
  cameBack,
  rateBasisPoints,
}: ReturnType<typeof comeBackRows>[number]) => ({
  firstJobs,
  cameBack,
  rateBasisPoints,
});

function comeBackRateCard({
  month,
  jobTypes,
  techs,
}: ReturningSums): ReturningCustomers["comeBackRate"] {
  const typeRows = comeBackRows(jobTypes);
  const techRows = comeBackRows(techs);
  const firstJobs = total(techs, (row) => row.firstJobs);
  const cameBack = total(techs, (row) => row.cameBack);
  // The last month had its COME_BACK_MONTHS before the asked one began.
  const lastBack = COME_BACK_MONTHS + 1;
  return {
    fromMonth: monthsBack(month, lastBack + COME_BACK_RATE_MONTHS - 1),
    toMonth: monthsBack(month, lastBack),
    firstJobs,
    cameBack,
    rateBasisPoints: rateOf(cameBack, firstJobs),
    jobTypes: {
      title: jobTypesTitle(typeRows),
      rows: typeRows.map((row) => ({ jobTypeId: row.id, name: row.name, ...countsOf(row) })),
    },
    techs: {
      title: techsTitle(techRows),
      rows: techRows.map((row) => ({ techId: row.id, name: row.name, ...countsOf(row) })),
    },
  };
}

/** Rows come most jobs first. */
function bestCustomersCard({
  bestCustomers: rows,
  jobsEver,
}: ReturningSums): ReturningCustomers["bestCustomers"] {
  if (rows === null) return null;
  const [top] = rows;
  if (top && top.jobsDone >= MIN_JOBS_TO_NAME) {
    const { customerId, jobsDone } = top;
    return { title: { kind: "used_most", customerId, jobsDone }, rows };
  }
  return { title: jobsEver === 0 ? NO_JOBS : NOT_ENOUGH_JOBS, rows };
}

function returningCustomersOf(sums: ReturningSums): ReturningCustomers {
  const numbers = newAndReturning(sums.days);
  const { before: sameDays, ...time } = overTime({
    ...sums,
    days: keptFromPast(sums.days),
    beforeDays: keptFromPast(sums.beforeDays),
  });
  const before = sameDays && {
    ...sameDays,
    ...newAndReturning(sums.beforeDays.filter((one) => one.day <= sameDays.throughDay)),
  };
  return {
    timeZone: sums.timeZone,
    month: sums.month,
    isRunning: sums.isRunning,
    throughDay: sums.throughDay,
    hasCharts: sums.jobsEver >= MIN_JOBS_FOR_CHARTS,
    numbers,
    before,
    ...time,
    newAndReturning: {
      title: shareTitle(jobsOf(numbers), before && jobsOf(before)),
      months: sums.months,
    },
    comeBackRate: comeBackRateCard(sums),
    callAgain: sums.callAgain,
    bestCustomers: bestCustomersCard(sums),
  };
}

export const getReturningCustomers =
  ({ returningSums }: { returningSums: Pick<ReturningCustomersRepo, "read"> }) =>
  async (
    userId: string,
    ask: { businessId: string; month: string | null },
  ): Promise<Result<ReturningCustomers, "not_found" | "future_month">> => {
    const read = await returningSums.read(userId, ask);
    return read.ok ? ok(returningCustomersOf(read.value)) : read;
  };
