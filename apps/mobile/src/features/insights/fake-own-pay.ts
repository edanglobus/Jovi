// Data and a fake API for My month, My week and Compare (B462): the months and the week of the
// pictures. Bright Home and Apex are the employers. December 22, 2026 is a Tuesday.
import {
  type ApiResult,
  type OwnJobPay,
  type OwnMonth,
  type OwnWeek,
  ownMonthSchema,
  ownWeekSchema,
  type RouteContract,
} from "@jovi/shared";

export const BRIGHT = "0193b6a0-7c00-7000-8000-00000000000a";
export const APEX = "0193b6a0-7c00-7000-8000-00000000000b";
export const THIRD = "0193b6a0-7c00-7000-8000-00000000000c";
export const OWN_SHOP = "0193b6a0-7c00-7000-8000-00000000000d";
export const ME = "0193b6a0-7c00-7000-8000-0000000000a1";
export const OTHER_PERSON = "0193b6a0-7c00-7000-8000-0000000000a2";
const ZONE = "America/Chicago";

const id = (n: number) => `0193b6a0-7c00-7000-8000-0000000001${String(n).padStart(2, "0")}`;

type Numbers = OwnMonth["numbers"];
export const numbers = (parts: Partial<Numbers> = {}): Numbers => ({
  earningsCents: 0,
  jobsDone: 0,
  jobsCanceled: 0,
  daysWorked: 0,
  averageEarningsCents: null,
  earningsPerDayCents: null,
  ...parts,
});

const TYPE_KEYS = ["safe_opening", "smart_lock", "car_key", "rekey", "lockout"];
type TypeRow = OwnMonth["jobTypes"]["rows"][number];
export const typeRow = (
  key: string,
  name: string,
  jobsDone: number,
  averageEarningsCents: number,
): TypeRow => ({
  jobTypeId: id(TYPE_KEYS.indexOf(key)),
  key,
  name,
  jobsDone,
  earningsCents: averageEarningsCents * jobsDone,
  averageEarningsCents,
  isTooFew: jobsDone < 3,
});

const MONTHS = ["2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"];
export const sixMonths = (cents: number[], months = MONTHS): OwnMonth["months"] =>
  months.map((month, index) => ({ month, ...numbers({ earningsCents: cents[index] ?? 0 }) }));

/** Dollars of day 1 to 22 of the picture; null: no job that day. */
const DAYS = [
  118,
  71,
  80,
  56,
  128,
  null,
  215,
  77,
  253,
  null,
  60,
  198,
  null,
  110,
  64,
  133,
  65,
  257,
  161,
  null,
  132,
  null,
];
export const dayRows = (dollars: (number | null)[]): OwnMonth["days"]["rows"] =>
  dollars.map((amount, index) => ({
    day: index + 1,
    earningsCents: (amount ?? 0) * 100,
    jobsDone: amount === null ? 0 : 3,
  }));
/** A running total of `cents` over days 1 to `days`, all of it on the last day. */
const line = (days: number, cents: number, from = 1) =>
  Array.from({ length: days - from + 1 }, (_, index) => ({
    day: from + index,
    earningsCents: from + index === days ? cents : 0,
  }));

/** Bright Home on December 22, as in phone-my-month.png. */
export const december = (parts: Partial<OwnMonth> = {}): OwnMonth =>
  ownMonthSchema.parse({
    timeZone: ZONE,
    month: "2026-12",
    isRunning: true,
    throughDay: 22,
    techPercent: 35,
    numbers: numbers({
      earningsCents: 217890,
      jobsDone: 32,
      jobsCanceled: 3,
      daysWorked: 17,
      averageEarningsCents: 6809,
      earningsPerDayCents: 12817,
    }),
    before: {
      month: "2026-11",
      throughDay: 22,
      numbers: numbers({
        earningsCents: 251200,
        jobsDone: 36,
        daysWorked: 16,
        averageEarningsCents: 6911,
        earningsPerDayCents: 15700,
      }),
    },
    expected: { earningsCents: 243790, jobsAdded: 4, jobsWithoutPrice: 0 },
    earningsByDay: {
      month: line(22, 217890),
      booked: line(31, 243790, 22),
      before: line(30, 345700),
    },
    days: { bestDay: 18, rows: dayRows(DAYS) },
    jobTypes: {
      title: {
        kind: "pays_best",
        jobTypeId: id(TYPE_KEYS.indexOf("smart_lock")),
        averageEarningsCents: 7675,
      },
      rows: [
        typeRow("safe_opening", "Safe opening", 2, 16200),
        typeRow("smart_lock", "Smart lock install", 4, 7675),
        typeRow("car_key", "Car key", 8, 7050),
        typeRow("rekey", "Rekey", 6, 6250),
        typeRow("lockout", "Lockout", 12, 5075),
      ],
    },
    months: sixMonths([271000, 262100, 208800, 297000, 345700, 217890]),
    bestMonth: "2026-11",
    firstJobs: null,
    ...parts,
  });

/** Apex on the same day, as in phone-my-month-employers.png. */
export const apexDecember = (parts: Partial<OwnMonth> = {}): OwnMonth =>
  december({
    techPercent: 40,
    numbers: numbers({
      earningsCents: 114740,
      jobsDone: 15,
      daysWorked: 9,
      averageEarningsCents: 7649,
      earningsPerDayCents: 12749,
    }),
    before: null,
    expected: null,
    earningsByDay: { month: line(22, 114740), booked: [], before: [] },
    jobTypes: {
      title: null,
      rows: [
        typeRow("smart_lock", "Smart lock install", 2, 9000),
        typeRow("car_key", "Car key", 3, 8300),
        typeRow("rekey", "Rekey", 4, 7600),
        typeRow("lockout", "Lockout", 6, 6900),
      ],
    },
    months: sixMonths([0, 0, 69000, 85000, 96000, 114740]),
    bestMonth: "2026-12",
    ...parts,
  });

/** Bright Home's whole November, a month that is over. */
export const november = (parts: Partial<OwnMonth> = {}): OwnMonth =>
  december({
    month: "2026-11",
    isRunning: false,
    throughDay: 30,
    numbers: numbers({
      earningsCents: 345700,
      jobsDone: 50,
      jobsCanceled: 2,
      daysWorked: 22,
      averageEarningsCents: 6914,
      earningsPerDayCents: 15714,
    }),
    before: {
      month: "2026-10",
      throughDay: 31,
      numbers: numbers({
        earningsCents: 297000,
        jobsDone: 45,
        daysWorked: 20,
        averageEarningsCents: 6600,
        earningsPerDayCents: 14850,
      }),
    },
    expected: null,
    earningsByDay: { month: line(30, 345700), booked: [], before: line(31, 297000) },
    days: { bestDay: 20, rows: dayRows(Array.from({ length: 30 }, () => 115)) },
    months: sixMonths(
      [262100, 271000, 262100, 208800, 297000, 345700],
      ["2026-06", ...MONTHS.slice(0, 5)],
    ),
    ...parts,
  });

/** A month with no job done. */
export const noJobs = (month: OwnMonth, jobsCanceled = 0): OwnMonth => ({
  ...month,
  numbers: numbers({ jobsCanceled }),
  before: null,
  expected: null,
  earningsByDay: { month: line(month.throughDay, 0), booked: [], before: [] },
  days: {
    bestDay: null,
    rows: month.days.rows.map(({ day }) => ({ day, earningsCents: 0, jobsDone: 0 })),
  },
  jobTypes: { title: { kind: "no_jobs" }, rows: [] },
});

let made = 0;
/** One job of a day in December 2026, closed at noon in Chicago. */
export const jobPay = (
  day: number,
  jobTypeName: string,
  [amountCents, partsCents, earningsCents]: [number, number, number],
): OwnJobPay => {
  made += 1;
  return {
    jobId: `0193b6a0-7c00-7000-8000-${String(made).padStart(12, "0")}`,
    jobTypeName,
    closedAt: `2026-12-${String(day).padStart(2, "0")}T18:00:00.000Z`,
    amountCents,
    partsCents,
    techPercent: 35,
    earningsCents,
  };
};

const day = (date: number, jobs: OwnJobPay[]): OwnWeek["days"][number] => ({
  day: `2026-12-${date}`,
  earningsCents: jobs.reduce((sum, job) => sum + job.earningsCents, 0),
  jobs,
});

/** The week of December 14, as in phone-my-week.png. */
export const week = (parts: Partial<OwnWeek> = {}): OwnWeek =>
  ownWeekSchema.parse({
    timeZone: ZONE,
    from: "2026-12-14",
    to: "2026-12-20",
    isRunning: false,
    through: "2026-12-20",
    earningsCents: 79065,
    jobsDone: 12,
    before: {
      from: "2026-12-07",
      through: "2026-12-13",
      earningsCents: 80365,
      jobsDone: 11,
    },
    bestDay: "2026-12-18",
    days: [
      day(14, [jobPay(14, "Rekey", [18000, 1500, 5775]), jobPay(14, "Lockout", [15000, 0, 5250])]),
      day(15, [jobPay(15, "Car key", [22500, 4200, 6405])]),
      day(16, [
        jobPay(16, "Car key", [29000, 5400, 8260]),
        jobPay(16, "Lockout", [14500, 0, 5075]),
      ]),
      day(17, [jobPay(17, "Lockout", [18500, 0, 6475])]),
      day(18, [
        jobPay(18, "Safe opening", [47000, 0, 16450]),
        jobPay(18, "Lockout", [12000, 0, 4200]),
        jobPay(18, "Lockout", [14500, 0, 5075]),
      ]),
      day(19, [
        jobPay(19, "Car key", [26000, 5500, 7175]),
        jobPay(19, "Lockout", [13500, 0, 4725]),
        jobPay(19, "Lockout", [12000, 0, 4200]),
      ]),
      day(20, []),
    ],
    ...parts,
  });

type Answer = ApiResult<unknown>;
export const ok = (value: unknown): Answer => ({ ok: true, value });
export const fail = (code: string, status = 400, path?: string): Answer => ({
  ok: false,
  status,
  error: { code, message: code, ...(path && { details: [{ path, message: "wrong" }] }) },
});
/** What the API client gives when no answer came. */
export const noAnswer = (): Answer => ({
  ok: false,
  error: { code: "service_unavailable", message: "No connection" },
});

interface Input {
  query?: Record<string, unknown>;
}

/** Answers each call with `answer`; a query the contract refuses throws. */
export function fakeCall(answer: (route: string, query: Record<string, unknown>) => Answer) {
  const sent: { route: string; query: Record<string, unknown> }[] = [];
  const call = async (route: RouteContract, input: Input) => {
    const query = input.query ?? {};
    if (route.query && !route.query.safeParse(query).success) {
      throw new Error(`the contract refuses this query of ${route.id}`);
    }
    sent.push({ route: route.id, query });
    return answer(route.id, query);
  };
  return { call: call as never, sent };
}

export const settle = () => new Promise((resolve) => setTimeout(resolve, 10));
