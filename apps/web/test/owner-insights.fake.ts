// Answers of `getOwnerInsights` (B460), each checked against the contract's response schema, so a
// fake can't drift from the API. The example is December 22, 2026 of design/v4/insights.
// Spec: agent-os/specs/2026-12-23-0012-web-insights. Never shipped.
import {
  getMoneyToActOn,
  getOwnerInsights,
  type InsightNumbers,
  type MoneyToActOn,
  monthChoices,
  type OwnerInsights,
} from "@jovi/shared";

const id = (end: string) => `0193b6a0-7c00-7000-8000-0000000000${end}`;
export const DANI = id("a3");
export const MIKE = id("a5");
export const CARLOS = id("a6");
export const LOCKOUT = id("e2");
export const CAR_KEY = id("e3");
export const SMART_LOCK = id("e4");
export const REKEY = id("e1");
export const SAFE = id("e5");

/** Throws when the answer is not one the API could send. */
const checked = (value: OwnerInsights): OwnerInsights =>
  getOwnerInsights.response.schema.parse(value);

/** Parts, average and cancel rate follow from the rest, as in the API. */
export function numbersOf(
  chargedCents: number,
  keptCents: number,
  techPayCents: number,
  jobsDone: number,
  jobsCanceled: number,
): InsightNumbers {
  const closed = jobsDone + jobsCanceled;
  return {
    chargedCents,
    keptCents,
    techPayCents,
    partsCents: chargedCents - keptCents - techPayCents,
    jobsDone,
    jobsCanceled,
    averageCents: jobsDone === 0 ? null : Math.round(chargedCents / jobsDone),
    cancelRateBasisPoints: closed === 0 ? null : Math.round((jobsCanceled * 10_000) / closed),
  };
}

export const daysIn = (month: string) =>
  new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).getUTCDate();

/** A running total from day `from` to `to`, growing evenly from `start` to exactly `end`. */
export const running = (from: number, to: number, start: number, end: number) =>
  Array.from({ length: to - from + 1 }, (_, index) => ({
    day: from + index,
    keptCents: to === from ? end : start + Math.round(((end - start) * index) / (to - from)),
  }));

/** Every block of the week; `jobs` says how many each holds. */
export const blocksOf = (jobs: (weekday: number, startHour: number) => number) =>
  Array.from({ length: 7 }, (_, weekday) =>
    Array.from({ length: 12 }, (_, block) => ({
      weekday,
      startHour: block * 2,
      jobs: jobs(weekday, block * 2),
    })),
  ).flat();

const DECEMBER = numbersOf(1906500, 1047400, 610000, 87, 5);
export const NOVEMBER = numbersOf(2193500, 1241700, 701500, 105, 7);

const december: OwnerInsights = {
  timeZone: "America/Chicago",
  month: "2026-12",
  isRunning: true,
  throughDay: 22,
  tech: null,
  numbers: DECEMBER,
  before: {
    month: "2026-11",
    throughDay: 22,
    numbers: numbersOf(1626000, 910000, 520000, 78, 6),
  },
  expected: { keptCents: 1175500, jobsAdded: 11, jobsWithoutPrice: 0 },
  keptByDay: {
    month: running(1, 22, 41000, 1047400),
    booked: running(22, 31, 1047400, 1175500),
    before: running(1, 30, 39000, 1241700),
  },
  whereMoneyWent: {
    title: { kind: "kept_share", keptBasisPoints: 5494 },
    months: [
      { month: "2026-07", ...numbersOf(1840000, 1050000, 620000, 88, 3) },
      { month: "2026-08", ...numbersOf(1980000, 1120000, 650000, 93, 3) },
      { month: "2026-09", ...numbersOf(1950000, 1090000, 630000, 90, 4) },
      { month: "2026-10", ...numbersOf(2080000, 1170000, 670000, 98, 9) },
      { month: "2026-11", ...NOVEMBER },
      { month: "2026-12", ...DECEMBER },
    ],
    bestMonth: "2026-11",
  },
  jobTypes: {
    title: {
      kind: "most_kept_and_best_per_job",
      mostKeptId: LOCKOUT,
      bestPerJobId: SAFE,
      timesTenths: 28,
    },
    mostDoneIds: [LOCKOUT, CAR_KEY],
    rows: [
      type(LOCKOUT, "Lockout", 34, 332000),
      type(CAR_KEY, "Car key", 21, 266500),
      type(SMART_LOCK, "Smart lock install", 14, 185200),
      type(REKEY, "Rekey", 14, 153500),
      { ...type(SAFE, "Safe opening", 4, 110200), isBestPerJob: true },
    ],
  },
  techs: {
    title: { kind: "most_charged", techId: DANI, biggestAverageTechId: CARLOS },
    rows: [
      {
        techId: DANI,
        name: "Dani",
        ...numbersOf(713500, 404700, 229800, 32, 3),
        best: ["jobs", "kept"],
      },
      { techId: MIKE, name: "Mike", ...numbersOf(642500, 362200, 210000, 32, 2), best: ["jobs"] },
      {
        techId: CARLOS,
        name: "Carlos",
        ...numbersOf(550500, 280500, 170200, 23, 0),
        best: ["average", "canceled"],
      },
    ],
  },
  nextToTechs: null,
  busyHours: {
    fromMonth: "2026-10",
    title: {
      kind: "busiest",
      weekday: 5,
      fromHour: 16,
      toHour: 20,
      jobs: 25,
      jobsInMonth: 8,
    },
    blocks: blocksOf((weekday, hour) =>
      weekday === 5 && hour === 16 ? 11 : weekday === 5 && hour === 18 ? 14 : hour < 6 ? 0 : 3,
    ),
  },
  gotAway: {
    jobs: 5,
    quotedCents: 112500,
    jobsWithoutPrice: 0,
    byReason: [
      { reason: "found_someone_else", jobs: 3, quotedCents: 59500, jobsWithoutPrice: 0 },
      { reason: "customer_canceled", jobs: 2, quotedCents: 53000, jobsWithoutPrice: 0 },
    ],
  },
  areas: {
    title: { kind: "most_kept", area: "Austin", keptCents: 493200 },
    rows: [
      area("Austin", 40, 900000, 493200),
      area("Cedar Park", 28, 576500, 319100),
      area("Round Rock", 19, 430000, 235100),
    ],
  },
  leadSources: {
    title: { kind: "most_jobs", leadSource: "google", jobs: 45 },
    rows: [
      { leadSource: "google", jobsDone: 45, chargedCents: 1017500 },
      { leadSource: "repeat", jobsDone: 27, chargedCents: 561000 },
      { leadSource: "referral", jobsDone: 15, chargedCents: 328000 },
    ],
  },
  payments: {
    paidToTechsCents: 861000,
    paidToBusinessCents: 1045500,
    rows: [
      { method: "card", jobsDone: 46, chargedCents: 1045500 },
      { method: "cash", jobsDone: 23, chargedCents: 443000 },
      { method: "zelle", jobsDone: 9, chargedCents: 238000 },
      { method: "check", jobsDone: 9, chargedCents: 180000 },
    ],
  },
  firstJobs: null,
};

function type(jobTypeId: string, name: string, jobsDone: number, keptCents: number) {
  return {
    jobTypeId,
    name,
    jobsDone,
    keptCents,
    keptPerJobCents: Math.round(keptCents / jobsDone),
    isBestPerJob: false,
  };
}

function area(name: string | null, jobsDone: number, chargedCents: number, keptCents: number) {
  return {
    area: name,
    jobsDone,
    chargedCents,
    keptCents,
    keptPerJobCents: Math.round(keptCents / jobsDone),
  };
}

/** December 22, 2026, with some parts changed. */
export const decemberValue = (parts: Partial<OwnerInsights> = {}): OwnerInsights =>
  checked({ ...december, ...parts });

/**
 * A finished month with `numbers`, against the whole month before (October's by default). A month
 * with no job has no title, row or money anywhere.
 */
export function finishedValue(
  month: string,
  numbers: InsightNumbers = NOVEMBER,
  parts: Partial<OwnerInsights> = {},
): OwnerInsights {
  const months = monthChoices(month).slice(0, 6).reverse();
  const before = months[4] as string;
  const beforeNumbers = numbersOf(2080000, 1170000, 670000, 98, 9);
  const nothing: Partial<OwnerInsights> =
    numbers.jobsDone > 0
      ? {}
      : {
          jobTypes: { title: { kind: "no_jobs" }, mostDoneIds: [], rows: [] },
          techs: { title: { kind: "no_jobs" }, rows: [] },
          areas: { title: { kind: "no_jobs" }, rows: [] },
          leadSources: { title: { kind: "no_jobs" }, rows: [] },
          payments: { paidToTechsCents: 0, paidToBusinessCents: 0, rows: [] },
          gotAway: { jobs: 0, quotedCents: 0, jobsWithoutPrice: 0, byReason: [] },
        };
  return decemberValue({
    month,
    isRunning: false,
    throughDay: daysIn(month),
    numbers,
    before: { month: before, throughDay: daysIn(before), numbers: beforeNumbers },
    expected: null,
    keptByDay: {
      month: running(1, daysIn(month), 0, numbers.keptCents),
      booked: [],
      before: running(1, daysIn(before), 0, beforeNumbers.keptCents),
    },
    whereMoneyWent: {
      title:
        numbers.keptCents > 0 && numbers.chargedCents > 0
          ? {
              kind: "kept_share",
              keptBasisPoints: Math.round((numbers.keptCents * 10_000) / numbers.chargedCents),
            }
          : { kind: "nothing_kept" },
      months: months.map((one, index) => ({
        month: one,
        ...(index === 5
          ? numbers
          : index === 4
            ? beforeNumbers
            : numbersOf(1000000 + index * 10000, 500000, 300000, 50, 2)),
      })),
      bestMonth: before,
    },
    ...nothing,
    ...parts,
  });
}

/** `$18,420` charged in 142 jobs, `$9,870` kept: the November of the pages' older tests. */
export const novemberOf142 = numbersOf(1842000, 987000, 600000, 142, 6);

const DANI_DECEMBER = numbersOf(713500, 404700, 229800, 32, 3);

/** One tech's December: Dani at 35%, of web-one-tech.png. */
export const daniValue = (parts: Partial<OwnerInsights> = {}): OwnerInsights =>
  decemberValue({
    tech: { techId: DANI, name: "Dani", techPercent: 35 },
    numbers: DANI_DECEMBER,
    before: {
      month: "2026-11",
      throughDay: 22,
      numbers: numbersOf(807000, 460000, 260000, 35, 2),
    },
    expected: { keptCents: 452800, jobsAdded: 4, jobsWithoutPrice: 0 },
    keptByDay: {
      month: running(1, 22, 20000, 404700),
      booked: running(22, 31, 404700, 452800),
      before: running(1, 30, 18000, 640000),
    },
    whereMoneyWent: {
      title: { kind: "kept_share", keptBasisPoints: 5672 },
      months: [
        { month: "2026-07", ...numbersOf(850000, 500000, 270000, 38, 2) },
        { month: "2026-08", ...numbersOf(840000, 490000, 260000, 38, 1) },
        { month: "2026-09", ...numbersOf(690000, 390000, 210000, 31, 5) },
        { month: "2026-10", ...numbersOf(950000, 550000, 300000, 43, 1) },
        { month: "2026-11", ...numbersOf(1130000, 640000, 350000, 49, 2) },
        { month: "2026-12", ...DANI_DECEMBER },
      ],
      bestMonth: "2026-11",
    },
    jobTypes: {
      title: { kind: "most_kept", mostKeptId: LOCKOUT },
      mostDoneIds: [LOCKOUT, CAR_KEY],
      rows: [
        type(LOCKOUT, "Lockout", 12, 113100),
        type(CAR_KEY, "Car key", 8, 104800),
        type(REKEY, "Rekey", 6, 69700),
        type(SAFE, "Safe opening", 2, 60100),
        type(SMART_LOCK, "Smart lock install", 4, 57000),
      ],
    },
    techs: null,
    nextToTechs: {
      team: {
        techs: 3,
        jobsDoneTenths: 290,
        jobsCanceledTenths: 17,
        averageCents: 21914,
        jobs: "more",
        bill: "bigger",
      },
      sameJob: {
        title: { kind: "charges_more", jobTypeId: SMART_LOCK, differenceCents: 1700 },
        rows: [
          sameJob(LOCKOUT, "Lockout", 12, 14500, 15800),
          sameJob(CAR_KEY, "Car key", 8, 25400, 24300),
          sameJob(REKEY, "Rekey", 6, 19600, 18400),
          sameJob(SMART_LOCK, "Smart lock install", 4, 31600, 29900),
          { ...sameJob(SAFE, "Safe opening", 2, 46300, 41800), isTooFew: true },
        ],
      },
    },
    gotAway: {
      jobs: 3,
      quotedCents: 59500,
      jobsWithoutPrice: 0,
      byReason: [
        { reason: "found_someone_else", jobs: 3, quotedCents: 59500, jobsWithoutPrice: 0 },
      ],
    },
    areas: {
      title: { kind: "most_kept", area: "Austin", keptCents: 152200 },
      rows: [
        area("Austin", 13, 290000, 152200),
        area("Cedar Park", 10, 220000, 127000),
        area("Round Rock", 9, 203500, 125500),
      ],
    },
    leadSources: {
      title: { kind: "most_jobs", leadSource: "google", jobs: 32 },
      rows: [{ leadSource: "google", jobsDone: 32, chargedCents: 713500 }],
    },
    payments: {
      paidToTechsCents: 310500,
      paidToBusinessCents: 403000,
      rows: [
        { method: "card", jobsDone: 17, chargedCents: 403000 },
        { method: "cash", jobsDone: 15, chargedCents: 310500 },
      ],
    },
    ...parts,
  });

function sameJob(
  jobTypeId: string,
  name: string,
  jobsDone: number,
  averageCents: number,
  othersAverageCents: number | null,
) {
  return { jobTypeId, name, jobsDone, averageCents, othersAverageCents, isTooFew: false };
}

type FirstJobs = NonNullable<OwnerInsights["firstJobs"]>;
const firstJob = (
  end: string,
  jobTypeName: string,
  tech: [string, string],
  closedAt: string,
  keptCents: number,
): FirstJobs["jobs"][number] => ({
  jobId: id(end),
  jobTypeName,
  techId: tech[0],
  techName: tech[1],
  closedAt,
  keptCents,
});

/** 3 jobs ever. The rekey closed at 9 PM on Monday, December 21 in Chicago: the 22nd in UTC. */
export const threeJobs: FirstJobs = {
  jobsDone: 3,
  jobsToGo: 7,
  chargedCents: 57500,
  keptCents: 31800,
  mostKeptJobId: id("f1"),
  jobs: [
    firstJob("f1", "Rekey", [DANI, "Dani"], "2026-12-22T03:00:00.000Z", 13000),
    firstJob("f2", "Lockout", [MIKE, "Mike"], "2026-12-20T18:00:00.000Z", 9800),
    firstJob("f3", "Lockout", [DANI, "Dani"], "2026-12-19T18:00:00.000Z", 9000),
  ],
};
export const noJobYet: FirstJobs = {
  jobsDone: 0,
  jobsToGo: 10,
  chargedCents: 0,
  keptCents: 0,
  mostKeptJobId: null,
  jobs: [],
};

/** Money to act on as in the design (B463): $1,240 unpaid, 6 of the last 10 estimates approved. */
export const moneyValue = (parts: Partial<MoneyToActOn> = {}): MoneyToActOn =>
  getMoneyToActOn.response.schema.parse({
    timeZone: "America/Chicago",
    unpaid: {
      title: { kind: "waiting", totalCents: 124_000, olderCents: 42_000 },
      invoices: 4,
      totalCents: 124_000,
      ages: [
        { age: "week", invoices: 2, totalCents: 42_500 },
        { age: "month", invoices: 1, totalCents: 39_500 },
        { age: "older", invoices: 1, totalCents: 42_000 },
      ],
    },
    estimates: {
      title: { kind: "became_jobs", becameJobs: 6, counted: 10 },
      results: [
        { result: "became_job", estimates: 6, totalCents: 218_000 },
        { result: "waiting", estimates: 2, totalCents: 86_000 },
        { result: "declined", estimates: 2, totalCents: 64_000 },
      ],
    },
    ...parts,
  });
