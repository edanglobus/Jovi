// The owner's Insights page, of the business or one tech (B458): the database adds up the jobs,
// this orders the rows, picks the titles and adds what booked jobs should bring.
// Spec: agent-os/specs/2026-12-23-0004-owner-insights-api
import {
  BUSY_BLOCK_HOURS,
  BUSY_MONTHS,
  type Cents,
  cancelKinds,
  DAY_HOURS,
  leadSources,
  MIN_JOBS_FOR_CHARTS,
  MIN_JOBS_TO_NAME,
  type OwnerInsights,
  ok,
  paymentMethods,
  type Result,
  taxOf,
  WEEKDAYS,
} from "@jovi/shared";
import { bestMarks } from "../domain/best-marks";
import { byText, inOrder, lastClosedFirst, listed, mostFirst, nullLast } from "../domain/in-order";
import { numbersOf, share, total } from "../domain/numbers";
import { monthsBack } from "../domain/same-day";
import {
  areasTitle,
  bestMonth,
  busiestTime,
  jobTypesTitle,
  leadSourcesTitle,
  sameJobTitle,
  techsTitle,
  whereMoneyWentTitle,
} from "../domain/titles";
import { overTime } from "./over-time";
import type { OwnerInsightsRepo, OwnerSums } from "./ports";

function jobTypesCard(sums: OwnerSums): OwnerInsights["jobTypes"] {
  const rows = inOrder(
    sums.jobTypes,
    mostFirst((row) => row.keptCents),
    byText((row) => row.name),
    byText((row) => row.jobTypeId),
  );
  const title = jobTypesTitle(rows);
  const bestPerJobId = title?.kind === "most_kept_and_best_per_job" ? title.bestPerJobId : null;
  return {
    title,
    mostDoneIds: inOrder(
      rows.filter((row) => row.jobsDone >= MIN_JOBS_TO_NAME),
      mostFirst((row) => row.jobsDone),
    )
      .slice(0, 2)
      .map((row) => row.jobTypeId),
    rows: rows.map(({ jobTypeId, name, jobsDone, keptCents, keptUnknownJobs = 0 }) => ({
      jobTypeId,
      name,
      jobsDone,
      keptCents,
      keptPerJobCents: share(keptCents, jobsDone - keptUnknownJobs) ?? 0,
      keptUnknownJobs,
      isBestPerJob: jobTypeId === bestPerJobId,
    })),
  };
}

function techsCard(sums: OwnerSums): NonNullable<OwnerInsights["techs"]> {
  const rows = inOrder(
    sums.techs.map(({ techId, name, ...numbers }) => ({ techId, name, ...numbersOf([numbers]) })),
    nullLast((row) => row.techId),
    mostFirst((row) => row.keptCents),
    byText((row) => row.name),
    byText((row) => row.techId),
  );
  const marks = bestMarks(rows);
  return {
    title: techsTitle(rows),
    rows: rows.map((row, index) => ({ ...row, best: marks[index] ?? [] })),
  };
}

/**
 * The asked tech against the average of every tech with a closed job. The asked one always counts,
 * also with none; fewer than two techs with a closed job is nothing to compare.
 */
function teamCard({ tech, ...sums }: OwnerSums): NonNullable<OwnerInsights["nextToTechs"]>["team"] {
  const techs = sums.techs.filter((row) => row.techId !== null);
  if (techs.length < 2) return null;
  const techCount = techs.some((row) => row.techId === tech?.techId)
    ? techs.length
    : techs.length + 1;
  const team = numbersOf(techs);
  const mine = numbersOf(sums.days);
  const jobsDoneTenths = Math.round((team.jobsDone * 10) / techCount);
  const against = mine.jobsDone * 10 - jobsDoneTenths;
  const billAgainst =
    mine.averageCents === null ? null : mine.averageCents - (team.averageCents ?? 0);
  return {
    techs: techCount,
    jobsDoneTenths,
    jobsCanceledTenths: Math.round((team.jobsCanceled * 10) / techCount),
    averageCents: team.averageCents,
    jobs: against > 0 ? "more" : against < 0 ? "fewer" : "same",
    bill:
      billAgainst === null
        ? null
        : billAgainst > 0
          ? "bigger"
          : billAgainst < 0
            ? "smaller"
            : "same",
  };
}

function nextToTechsCard(sums: OwnerSums): NonNullable<OwnerInsights["nextToTechs"]> {
  const rows = inOrder(
    sums.jobTypes,
    mostFirst((row) => row.jobsDone),
    byText((row) => row.name),
    byText((row) => row.jobTypeId),
  ).map((row) => ({
    jobTypeId: row.jobTypeId,
    name: row.name,
    jobsDone: row.jobsDone,
    averageCents: share(row.chargedCents, row.jobsDone) ?? 0,
    othersAverageCents: share(row.othersChargedCents, row.othersJobsDone),
    isTooFew: Math.min(row.jobsDone, row.othersJobsDone) < MIN_JOBS_TO_NAME,
  }));
  return { team: teamCard(sums), sameJob: { title: sameJobTitle(rows), rows } };
}

function busyHoursCard(sums: OwnerSums): OwnerInsights["busyHours"] {
  const perDay = DAY_HOURS / BUSY_BLOCK_HOURS;
  return {
    fromMonth: monthsBack(sums.month, BUSY_MONTHS - 1),
    title: busiestTime(sums.busy),
    blocks: Array.from({ length: WEEKDAYS * perDay }, (_, index) => {
      const weekday = Math.floor(index / perDay);
      const startHour = (index % perDay) * BUSY_BLOCK_HOURS;
      const block = sums.busy.find((b) => b.weekday === weekday && b.startHour === startHour);
      return { weekday, startHour, jobs: block?.jobs ?? 0 };
    }),
  };
}

function gotAwayCard({ gotAway }: OwnerSums): OwnerInsights["gotAway"] {
  return {
    jobs: total(gotAway, (row) => row.jobs),
    quotedCents: total(gotAway, (row) => row.quotedCents),
    jobsWithoutPrice: total(gotAway, (row) => row.jobsWithoutPrice),
    byReason: inOrder(
      gotAway,
      mostFirst((row) => row.quotedCents),
      mostFirst((row) => row.jobs),
      listed(cancelKinds, (row) => row.reason),
    ),
  };
}

function areasCard(sums: OwnerSums): OwnerInsights["areas"] {
  const rows = inOrder(
    sums.areas,
    nullLast((row) => row.area),
    mostFirst((row) => row.keptCents),
    byText((row) => row.area),
  );
  return {
    title: areasTitle(rows),
    rows: rows.map((row) => ({
      ...row,
      keptPerJobCents: share(row.keptCents, row.jobsDone - (row.keptUnknownJobs ?? 0)) ?? 0,
    })),
  };
}

function leadSourcesCard(sums: OwnerSums): OwnerInsights["leadSources"] {
  const rows = inOrder(
    sums.leadSources,
    nullLast((row) => row.leadSource),
    mostFirst((row) => row.jobsDone),
    mostFirst((row) => row.chargedCents),
    listed([...leadSources, null], (row) => row.leadSource),
  );
  return { title: leadSourcesTitle(rows), rows };
}

function paymentsCard({ payments }: OwnerSums): OwnerInsights["payments"] {
  const rows = [...paymentMethods, null].flatMap((method) => {
    const paid = payments.filter((row) => row.method === method);
    if (paid.length === 0) return [];
    return {
      method,
      jobsDone: total(paid, (row) => row.jobsDone),
      chargedCents: total(paid, (row) => row.chargedCents),
    };
  });
  const charged = total(payments, (row) => row.chargedCents);
  const paidToTechsCents = total(
    payments.filter((row) => row.paidTo === "tech"),
    (row) => row.chargedCents,
  );
  return {
    paidToTechsCents,
    paidToBusinessCents: charged - paidToTechsCents,
    // Already in paymentMethods order, which sorting keeps on a tie.
    rows: inOrder(
      rows,
      nullLast((row) => row.method),
      mostFirst((row) => row.chargedCents),
    ),
  };
}

/** null once the business did enough jobs for charts, and for one tech. */
function firstJobsCard({ tech, jobsEver, firstJobs }: OwnerSums): OwnerInsights["firstJobs"] {
  if (tech !== null || jobsEver >= MIN_JOBS_FOR_CHARTS) return null;
  const [most, second] = inOrder(
    firstJobs,
    mostFirst((job) => job.keptCents),
  );
  return {
    jobsDone: jobsEver,
    jobsToGo: MIN_JOBS_FOR_CHARTS - jobsEver,
    chargedCents: total(firstJobs, (job) => job.chargedCents),
    keptCents: total(firstJobs, (job) => job.keptCents),
    mostKeptJobId:
      most && second && most.keptCents > 0 && most.keptCents > second.keptCents ? most.jobId : null,
    jobs: lastClosedFirst(firstJobs).map(({ chargedCents: _, ...job }) => job),
  };
}

/** The kept and the expected money with the tax in them (B1004); null for one tech. */
function withTax(
  { taxToHandOverCents: tax, booked }: OwnerSums,
  keptCents: number,
  expectedCents: number | null,
): Pick<OwnerInsights, "keptWithTaxCents" | "expectedWithTaxCents"> {
  if (typeof tax !== "number") return { keptWithTaxCents: null, expectedWithTaxCents: null };
  const bookedTax = total(booked, ({ quotedPriceCents, taxBasisPoints }) =>
    taxOf((quotedPriceCents ?? 0) as Cents, taxBasisPoints),
  );
  return {
    keptWithTaxCents: keptCents + tax,
    expectedWithTaxCents: expectedCents === null ? null : expectedCents + tax + bookedTax,
  };
}

function ownerInsightsOf(sums: OwnerSums): OwnerInsights {
  const numbers = numbersOf(sums.days);
  const isBusiness = sums.tech === null;
  const { before, expected, keptByDay } = overTime(sums);
  const months = inOrder(
    sums.months,
    byText((row) => row.month),
  );
  return {
    timeZone: sums.timeZone,
    month: sums.month,
    isRunning: sums.isRunning,
    throughDay: sums.throughDay,
    tech: sums.tech,
    numbers,
    taxToHandOverCents: sums.taxToHandOverCents,
    ...withTax(sums, numbers.keptCents, expected?.keptCents ?? null),
    keptUnknownJobs: sums.keptUnknownJobs,
    before: before && {
      ...before,
      numbers: numbersOf(sums.beforeDays.filter((one) => one.day <= before.throughDay)),
    },
    expected,
    keptByDay,
    whereMoneyWent: {
      title: whereMoneyWentTitle(numbers),
      months: months.map((row) => ({ month: row.month, ...numbersOf([row]) })),
      bestMonth: bestMonth(months),
    },
    jobTypes: jobTypesCard(sums),
    techs: isBusiness ? techsCard(sums) : null,
    nextToTechs: isBusiness ? null : nextToTechsCard(sums),
    busyHours: busyHoursCard(sums),
    gotAway: gotAwayCard(sums),
    areas: areasCard(sums),
    leadSources: leadSourcesCard(sums),
    payments: paymentsCard(sums),
    firstJobs: firstJobsCard(sums),
  };
}

export const getOwnerInsights =
  ({ ownerSums }: { ownerSums: OwnerInsightsRepo }) =>
  async (
    userId: string,
    ask: { businessId: string; month: string | null; techId: string | null },
  ): Promise<Result<OwnerInsights, "not_found" | "future_month">> => {
    const read = await ownerSums.read(userId, ask);
    return read.ok ? ok(ownerInsightsOf(read.value)) : read;
  };
