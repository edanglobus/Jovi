// B458 acceptance, API side: GET /v1/insights/owner through the app, with a fake database.
// The database answers raw sums in any order (supabase/tests/owner_insights.sql decides them); the
// API orders the rows, picks the titles and adds the booked jobs.
// Spec: agent-os/specs/2026-12-23-0004-owner-insights-api
import { type ApiError, DEFAULT_TECH_PERCENT, type OwnerInsights } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "../../../../app";
import { createFakeDb, dbRefused } from "../../../../platform/db";
import type { Caller } from "../../../../platform/http";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";
import { splitClose } from "../../../ledger";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const DANI = "0193b6a0-7c00-7000-8000-0000000000a3";
const CARLOS = "0193b6a0-7c00-7000-8000-0000000000a4";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OTHER_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000b";
const LOCKOUT = "0193b6a0-7c00-7000-8000-0000000000e1";
const REKEY = "0193b6a0-7c00-7000-8000-0000000000e2";
const SAFE = "0193b6a0-7c00-7000-8000-0000000000e3";
const job = (n: number) => `0193b6a0-7c00-7000-8000-0000000000c${n}`;

const callers: Record<string, Caller> = {
  olive: { userId: OLIVE, businesses: { [BUSINESS]: ["analytics.view_all", "job.view_all"] } },
  ann: { userId: ANN, businesses: { [BUSINESS]: ["job.accept", "job.update_status"] } },
};

/** charged = kept + tech pay + parts. */
const sums = (
  kept: number,
  techPay: number,
  parts: number,
  jobsDone: number,
  jobsCanceled: number,
) => ({
  charged_cents: kept + techPay + parts,
  kept_cents: kept,
  tech_pay_cents: techPay,
  parts_cents: parts,
  jobs_done: jobsDone,
  jobs_canceled: jobsCanceled,
});
const none = sums(0, 0, 0, 0, 0);
const monthTotal = sums(1047400, 639100, 220000, 87, 5);
const daniSums = sums(500000, 300000, 100000, 40, 2);

const techs = [
  { tech_id: ANN, name: "Ann", ...sums(167400, 109100, 30000, 20, 1) },
  { tech_id: DANI, name: "Dani", ...daniSums },
  { tech_id: CARLOS, name: "Carlos", ...sums(380000, 230000, 90000, 27, 2) },
];

const jobType = (id: string, name: string, jobs: number, charged: number, kept: number) => ({
  job_type_id: id,
  name,
  jobs_done: jobs,
  charged_cents: charged,
  kept_cents: kept,
  // The other techs' jobs of this type; only for one tech.
  others_jobs_done: 0,
  others_charged_cents: 0,
});

const booked = (
  day: number,
  price: number | null,
  percents: { job?: number; jobType?: number; tech?: number } = {},
) => ({
  day,
  quoted_price_cents: price,
  tax_basis_points: null,
  job_percent: percents.job ?? null,
  job_type_percent: percents.jobType ?? null,
  tech_percent: percents.tech ?? null,
});

/** December 2026 read on the 22nd: what analytics.owner_insights answers. */
const december = {
  outcome: "ok",
  time_zone: "America/New_York",
  month: "2026-12",
  is_running: true,
  through_day: 22,
  business_percent: 40,
  tech: null as unknown,
  // Only days with a closed job.
  days: [
    { day: 5, ...daniSums },
    { day: 22, ...sums(547400, 339100, 120000, 47, 3) },
  ],
  // The whole month before.
  before_days: [
    { day: 10, ...sums(60000, 35000, 5000, 5, 1) },
    { day: 25, ...sums(12000, 8000, 0, 1, 0) },
  ],
  months: [
    { month: "2026-07", ...none },
    { month: "2026-08", ...none },
    { month: "2026-09", ...none },
    { month: "2026-10", ...none },
    { month: "2026-11", ...sums(72000, 43000, 5000, 6, 1) },
    { month: "2026-12", ...monthTotal },
  ],
  job_types: [
    jobType(REKEY, "Rekey", 22, 646500, 321400),
    jobType(SAFE, "Safe opening", 5, 260000, 138000),
    jobType(LOCKOUT, "Lockout", 60, 1000000, 588000),
  ],
  techs,
  // Blocks with a job only; jobs_in_month: the part closed in the asked month.
  busy: [
    { weekday: 5, start_hour: 16, jobs: 10, jobs_in_month: 4 },
    { weekday: 5, start_hour: 18, jobs: 12, jobs_in_month: 5 },
    { weekday: 1, start_hour: 8, jobs: 3, jobs_in_month: 1 },
  ],
  got_away: [
    { reason: "other", jobs: 1, quoted_cents: 0, jobs_without_price: 1 },
    { reason: "price_too_high", jobs: 2, quoted_cents: 30000, jobs_without_price: 0 },
  ],
  areas: [
    { area: null, jobs_done: 7, charged_cents: 106500, kept_cents: 47400 },
    { area: "Austin", jobs_done: 80, charged_cents: 1800000, kept_cents: 1000000 },
  ],
  lead_sources: [
    { lead_source: null, jobs_done: 37, charged_cents: 706500 },
    { lead_source: "google", jobs_done: 50, charged_cents: 1200000 },
  ],
  payments: [
    { method: "card", paid_to: "business", jobs_done: 40, charged_cents: 900000 },
    { method: "cash", paid_to: "business", jobs_done: 7, charged_cents: 106500 },
    { method: "cash", paid_to: "tech", jobs_done: 40, charged_cents: 900000 },
  ],
  // By the day the job starts; a finished month has none.
  booked: [
    booked(28, 20000, { tech: 35 }),
    booked(29, 10000, { jobType: 50, tech: 35 }),
    booked(20, 5000, { job: 60, jobType: 50, tech: 35 }),
    booked(30, null, { tech: 35 }),
    booked(31, 10000),
  ],
  jobs_ever: 500,
  // Filled only while jobs_ever is under 10.
  first_jobs: [] as unknown[],
};

/** The same month for Dani: her sums and rows, the techs of the whole business next to her. */
const daniDecember = {
  ...december,
  tech: { tech_id: DANI, name: "Dani", tech_percent: 35 },
  days: [{ day: 5, ...daniSums }],
  before_days: [],
  months: december.months.map((one) =>
    one.month === "2026-12" ? { month: one.month, ...daniSums } : { month: one.month, ...none },
  ),
  job_types: [
    {
      ...jobType(LOCKOUT, "Lockout", 4, 60000, 30000),
      others_jobs_done: 3,
      others_charged_cents: 30000,
    },
    {
      ...jobType(SAFE, "Safe opening", 2, 100000, 60000),
      others_jobs_done: 10,
      others_charged_cents: 200000,
    },
    jobType(REKEY, "Rekey", 34, 740000, 410000),
  ],
};

const noJobs = {
  ...december,
  days: [],
  before_days: [],
  months: december.months.map(({ month }) => ({ month, ...none })),
  job_types: [],
  techs: [],
  busy: [],
  got_away: [],
  areas: [],
  lead_sources: [],
  payments: [],
  booked: [],
  jobs_ever: 0,
};

function setup(answer: unknown = december, refuse = false) {
  const db = createFakeDb(() => {
    if (refuse) throw dbRefused("only someone who sees all analytics reads the owner numbers");
    return [{ answer }];
  });
  const app = createApp({
    logger: createLogger("fatal"),
    errorReporter: createFakeErrorReporter(),
    verifyToken: async (token) => {
      const found = callers[token];
      if (!found) throw new Error("unknown test token");
      return found;
    },
    db,
  });
  const get = (query = `businessId=${BUSINESS}`, token = "olive") =>
    app.request(`/v1/insights/owner?${query}`, { headers: { authorization: `Bearer ${token}` } });
  return { get, db };
}

async function read(answer: unknown = december) {
  const response = await setup(answer).get();
  expect(response.status, await response.clone().text()).toBe(200);
  return (await response.json()) as OwnerInsights;
}

const errorOf = async (response: Response) => ((await response.json()) as ApiError).error;
const total = (values: number[]) => values.reduce((sum, value) => sum + value, 0);

describe("GET /v1/insights/owner: against the month before", () => {
  it("given December 22, when the owner reads December, then the change is against November 1 to 22", async () => {
    const body = await read();

    expect(body).toMatchObject({ month: "2026-12", isRunning: true, throughDay: 22 });
    expect(body.before).toEqual({
      month: "2026-11",
      throughDay: 22,
      numbers: {
        chargedCents: 100000,
        keptCents: 60000,
        techPayCents: 35000,
        partsCents: 5000,
        jobsDone: 5,
        jobsCanceled: 1,
        averageCents: 20000,
        cancelRateBasisPoints: 1667,
      },
    });
  });

  it("given a finished month, then the change is against the whole month before and there is no expected number", async () => {
    const body = await read({ ...december, is_running: false, through_day: 31, booked: [] });

    expect(body.before).toMatchObject({ throughDay: 30, numbers: { jobsDone: 6 } });
    expect(body.expected).toBeNull();
    expect(body.keptByDay.booked).toEqual([]);
  });

  it("given a month before with no job done or canceled, then `before` is null and its days are empty", async () => {
    const body = await read({ ...december, before_days: [] });

    expect(body.before).toBeNull();
    expect(body.keptByDay.before).toEqual([]);
  });

  it("given a typed month before the year 1000, then the answer is not an error: years keep 4 digits", async () => {
    const body = await read({ ...december, month: "1000-01", is_running: false, booked: [] });

    expect(body.before).toMatchObject({ month: "0999-12", throughDay: 31 });
    expect(body.busyHours.fromMonth).toBe("0999-11");
  });

  it("given jobs only after the 22nd of the month before, then `before` has zeros and is not null", async () => {
    const body = await read({ ...december, before_days: december.before_days.slice(1) });

    expect(body.before?.numbers).toMatchObject({
      jobsDone: 0,
      chargedCents: 0,
      averageCents: null,
    });
  });
});

describe("GET /v1/insights/owner: money", () => {
  it("given any month, then kept + techs' pay + parts = charged, to the cent", async () => {
    const { numbers } = await read();

    expect(numbers).toEqual({
      chargedCents: 1906500,
      keptCents: 1047400,
      techPayCents: 639100,
      partsCents: 220000,
      jobsDone: 87,
      jobsCanceled: 5,
      averageCents: 21914,
      cancelRateBasisPoints: 543,
    });
    expect(numbers.keptCents + numbers.techPayCents + numbers.partsCents).toBe(
      numbers.chargedCents,
    );
  });

  it("given the day by day kept line, then its last day equals the month's kept", async () => {
    const { keptByDay, numbers } = await read();

    expect(keptByDay.month).toHaveLength(22);
    expect(keptByDay.month[3]).toEqual({ day: 4, keptCents: 0 });
    expect(keptByDay.month[4]).toEqual({ day: 5, keptCents: 500000 });
    expect(keptByDay.month.at(-1)).toEqual({ day: 22, keptCents: numbers.keptCents });
    expect(keptByDay.before).toHaveLength(30);
    expect(keptByDay.before.at(-1)).toEqual({ day: 30, keptCents: 72000 });
  });

  it("given the 6 months, then the last one equals the month's numbers, and an empty month has zeros", async () => {
    const { numbers, whereMoneyWent } = await read();

    expect(whereMoneyWent.title).toEqual({ kind: "kept_share", keptBasisPoints: 5494 });
    expect(whereMoneyWent.months.at(-1)).toEqual({ month: "2026-12", ...numbers });
    expect(whereMoneyWent.months[0]).toMatchObject({
      month: "2026-07",
      chargedCents: 0,
      averageCents: null,
      cancelRateBasisPoints: null,
    });
    expect(whereMoneyWent.bestMonth).toBe("2026-12");
  });

  it("given job types, techs, areas and payments, then each list's money adds up to the month's", async () => {
    const { numbers, jobTypes, techs: people, areas, payments } = await read();

    expect(total(jobTypes.rows.map((row) => row.keptCents))).toBe(numbers.keptCents);
    expect(total(people?.rows.map((row) => row.keptCents) ?? [])).toBe(numbers.keptCents);
    expect(total(areas.rows.map((row) => row.chargedCents))).toBe(numbers.chargedCents);
    expect(total(payments.rows.map((row) => row.chargedCents))).toBe(numbers.chargedCents);
    expect(payments).toEqual({
      paidToTechsCents: 900000,
      paidToBusinessCents: 1006500,
      rows: [
        { method: "cash", jobsDone: 47, chargedCents: 1006500 },
        { method: "card", jobsDone: 40, chargedCents: 900000 },
      ],
    });
  });

  it("given parts that cost more than the business share, then kept is below 0 and the title says `nothing_kept`", async () => {
    const loss = sums(-600, -400, 5000, 1, 0);

    const body = await read({
      ...december,
      days: [{ day: 5, ...loss }],
      months: [...december.months.slice(0, 5), { month: "2026-12", ...loss }],
    });

    expect(body.numbers.keptCents).toBe(-600);
    expect(body.whereMoneyWent.title).toEqual({ kind: "nothing_kept" });
  });
});

describe("GET /v1/insights/owner: the lists", () => {
  // Spec: agent-os/specs/2026-12-27-0930-import-past-jobs (B855)
  it("given 2 of 4 imported jobs whose file doesn't say what was kept, then kept per job is over the other 2, for the type and the area", async () => {
    const [type] = december.job_types;
    const body = await read({
      ...december,
      job_types: [{ ...type, jobs_done: 4, kept_cents: 20000, kept_unknown_jobs: 2 }],
      areas: [
        { area: null, jobs_done: 4, charged_cents: 90000, kept_cents: 20000, kept_unknown_jobs: 2 },
      ],
    });

    const expected = { jobsDone: 4, keptPerJobCents: 10000, keptUnknownJobs: 2 };
    expect(body.jobTypes.rows[0]).toMatchObject(expected);
    expect(body.areas.rows[0]).toMatchObject(expected);
  });

  it("given a safe opening at $276 per job and lockouts, the most kept, at $98, then the title says 2.8 times", async () => {
    const { jobTypes } = await read();

    expect(jobTypes.title).toEqual({
      kind: "most_kept_and_best_per_job",
      mostKeptId: LOCKOUT,
      bestPerJobId: SAFE,
      timesTenths: 28,
    });
    expect(jobTypes.mostDoneIds).toEqual([LOCKOUT, REKEY]);
    expect(jobTypes.rows.map((row) => [row.name, row.keptPerJobCents, row.isBestPerJob])).toEqual([
      ["Lockout", 9800, false],
      ["Rekey", 14609, false],
      ["Safe opening", 27600, true],
    ]);
  });

  it("given three techs, then the most kept is first and the best numbers are marked", async () => {
    const { techs: people } = await read();

    expect(people?.title).toEqual({
      kind: "most_charged",
      techId: DANI,
      biggestAverageTechId: CARLOS,
    });
    expect(people?.rows.map((row) => [row.name, row.best])).toEqual([
      ["Dani", ["jobs", "kept"]],
      ["Carlos", ["average"]],
      ["Ann", ["canceled"]],
    ]);
  });

  it("given most jobs with no area, or no lead source set, then that row is last and never named", async () => {
    const { areas, leadSources } = await read({
      ...december,
      areas: [
        { area: null, jobs_done: 80, charged_cents: 1800000, kept_cents: 1000000 },
        { area: "Austin", jobs_done: 7, charged_cents: 106500, kept_cents: 47400 },
      ],
      lead_sources: [
        { lead_source: null, jobs_done: 50, charged_cents: 1200000 },
        { lead_source: "google", jobs_done: 37, charged_cents: 706500 },
      ],
    });

    expect(areas.title).toEqual({ kind: "most_kept", area: "Austin", keptCents: 47400 });
    expect(areas.rows.map((row) => row.area)).toEqual(["Austin", null]);
    expect(leadSources.title).toEqual({ kind: "most_jobs", leadSource: "google", jobs: 37 });
    expect(leadSources.rows.map((row) => row.leadSource)).toEqual(["google", null]);
  });

  it("given every job type and area kept 0 or less, then none is named: the titles are null", async () => {
    const { jobTypes, areas } = await read({
      ...december,
      job_types: [jobType(LOCKOUT, "Lockout", 5, 1000, -600)],
      areas: [{ area: "Austin", jobs_done: 5, charged_cents: 1000, kept_cents: -600 }],
    });

    expect([jobTypes.title, areas.title]).toEqual([null, null]);
    expect([jobTypes.rows.length, areas.rows.length]).toEqual([1, 1]);
  });

  it("given most jobs on Friday from 4 to 8 PM, then the title says so, and every block of the week is there", async () => {
    const { busyHours } = await read();

    expect(busyHours.fromMonth).toBe("2026-10");
    expect(busyHours.title).toEqual({
      kind: "busiest",
      weekday: 5,
      fromHour: 16,
      toHour: 20,
      jobs: 22,
      jobsInMonth: 9,
    });
    expect(busyHours.blocks).toHaveLength(84);
    expect(busyHours.blocks[0]).toEqual({ weekday: 0, startHour: 0, jobs: 0 });
    expect(busyHours.blocks[5 * 12 + 8]).toEqual({ weekday: 5, startHour: 16, jobs: 10 });
  });

  it("given a canceled job with no quoted price, then it counts as a job and adds no money", async () => {
    const { gotAway } = await read();

    expect(gotAway).toEqual({
      jobs: 3,
      quotedCents: 30000,
      jobsWithoutPrice: 1,
      byReason: [
        { reason: "price_too_high", jobs: 2, quotedCents: 30000, jobsWithoutPrice: 0 },
        { reason: "other", jobs: 1, quotedCents: 0, jobsWithoutPrice: 1 },
      ],
    });
  });
});

describe("GET /v1/insights/owner: expected", () => {
  const expectedOf = async (row: ReturnType<typeof booked>) => {
    const body = await read({ ...december, booked: [row] });
    return (body.expected?.keptCents ?? 0) - body.numbers.keptCents;
  };

  it("given booked jobs with and without a quoted price, then expected adds only those with one and says how many", async () => {
    const { expected, keptByDay } = await read();

    // $130 + $50 + $20 + $60 on top of the $10,474 kept so far.
    expect(expected).toEqual({ keptCents: 1073400, jobsAdded: 4, jobsWithoutPrice: 1 });
    // The job of the 20th is late, so it counts today.
    expect(keptByDay.booked[0]).toEqual({ day: 22, keptCents: 1049400 });
    expect(keptByDay.booked.at(-1)).toEqual({ day: 31, keptCents: 1073400 });
  });

  // Spec: agent-os/specs/2027-01-02-0000-iphone-test-notes (B1004)
  it("given tax on done and booked jobs, then the expected money is there with both taxes too", async () => {
    const body = await read({
      ...december,
      tax_to_hand_over_cents: 2800,
      booked: [{ ...booked(28, 20000), tax_basis_points: 800 }, booked(29, null)],
    });

    expect(body.expectedWithTaxCents).toBe((body.expected?.keptCents ?? 0) + 2800 + 1600);
  });

  // $200 and $16 of tax: the customer pays $216, the tech gets 40% of it ($86.40), $129.60 stays.
  it("given a tech who shares the tax, then the booked job adds what is left of the customer's money, once without the tech's part", async () => {
    const shared = {
      ...booked(28, 20000, { job: 40 }),
      tax_basis_points: 800,
      tech_shares_tax: true,
    };
    const ask = async (jobs: unknown[]) =>
      (await read({ ...december, tax_to_hand_over_cents: 0, booked: jobs })).expectedWithTaxCents ??
      0;

    expect((await ask([shared])) - (await ask([]))).toBe(12960);
  });

  it("given a booked job of $200 and a tech at 35%, then expected adds $130; a job percent or a job type percent beats the tech's, as at close", async () => {
    const added = [
      await expectedOf(booked(28, 20000, { tech: 35 })),
      await expectedOf(booked(28, 20000, { jobType: 50, tech: 35 })),
      await expectedOf(booked(28, 20000, { job: 60, jobType: 50, tech: 35 })),
    ];

    expect(added).toEqual([13000, 10000, 8000]);
  });

  it("given a booked job with no tech, then the business default percent is used", async () => {
    const added = await expectedOf(booked(28, 20000));

    expect(added).toBe(12000);
  });

  it("given a business with no default percent, then a booked job with no tech uses the app's default, as at close", async () => {
    const body = await read({
      ...december,
      business_percent: null,
      booked: [booked(28, 20000)],
    });

    const kept = 20000 - (20000 * DEFAULT_TECH_PERCENT) / 100;
    expect((body.expected?.keptCents ?? 0) - body.numbers.keptCents).toBe(kept);
  });
});

describe("GET /v1/insights/owner: one tech", () => {
  it("given a tech, then `techs` and `firstJobs` are null and `nextToTechs` is set; for the business it is the other way", async () => {
    const dani = await read({ ...daniDecember, jobs_ever: 3 });
    const business = await read({ ...december, jobs_ever: 3 });

    expect(dani.tech).toEqual({ techId: DANI, name: "Dani", techPercent: 35 });
    expect([dani.techs, dani.firstJobs]).toEqual([null, null]);
    expect(dani.nextToTechs).not.toBeNull();
    expect(business.tech).toBeNull();
    expect(business.nextToTechs).toBeNull();
    expect(business.techs).not.toBeNull();
    expect(business.firstJobs).not.toBeNull();
  });

  it("given 3 techs with 87 jobs and 5 canceled, then the team averages are 29 and 1.7 per tech", async () => {
    const { nextToTechs } = await read(daniDecember);

    expect(nextToTechs?.team).toEqual({
      techs: 3,
      jobsDoneTenths: 290,
      jobsCanceledTenths: 17,
      averageCents: 21914,
      jobs: "more",
      bill: "bigger",
    });
  });

  it("given only one tech with jobs, then `team` is null", async () => {
    const { nextToTechs } = await read({
      ...daniDecember,
      techs: [techs[1], { tech_id: null, name: null, ...sums(0, 0, 0, 0, 2) }],
    });

    expect(nextToTechs).not.toBeNull();
    expect(nextToTechs?.team).toBeNull();
  });

  it("given a tech with no closed job next to two with some, then the team averages count them too", async () => {
    const { nextToTechs } = await read({ ...daniDecember, days: [], techs: [techs[0], techs[2]] });

    // 47 jobs and 3 canceled over 3 techs.
    expect(nextToTechs?.team).toMatchObject({
      techs: 3,
      jobsDoneTenths: 157,
      jobsCanceledTenths: 10,
      jobs: "fewer",
      bill: null,
    });
  });

  it("given a tech with no closed job and only one other tech with some, then `team` is null", async () => {
    const { nextToTechs } = await read({ ...daniDecember, days: [], techs: [techs[0]] });

    expect(nextToTechs?.team).toBeNull();
  });

  it("given a job type this tech did 4 times and the others 3 times, then both average prices show and it may be named", async () => {
    const { nextToTechs } = await read(daniDecember);

    expect(nextToTechs?.sameJob.title).toEqual({
      kind: "charges_more",
      jobTypeId: LOCKOUT,
      differenceCents: 5000,
    });
    expect(nextToTechs?.sameJob.rows[1]).toEqual({
      jobTypeId: LOCKOUT,
      name: "Lockout",
      jobsDone: 4,
      averageCents: 15000,
      othersAverageCents: 10000,
      isTooFew: false,
    });
  });

  it("given a job type this tech or the others did 2 times, then it is too few to compare", async () => {
    const { nextToTechs } = await read(daniDecember);

    expect(nextToTechs?.sameJob.rows[2]).toMatchObject({ jobTypeId: SAFE, isTooFew: true });
  });

  it("given a job type no other tech did, then the others' average is null", async () => {
    const { nextToTechs } = await read(daniDecember);

    expect(nextToTechs?.sameJob.rows[0]).toMatchObject({
      jobTypeId: REKEY,
      othersAverageCents: null,
      isTooFew: true,
    });
  });

  it("given a tech who left the business, then their months still answer, with no percent", async () => {
    const left = { tech_id: DANI, name: "Dani", tech_percent: null };

    const body = await read({ ...daniDecember, tech: left });

    expect(body.tech).toEqual({ techId: DANI, name: "Dani", techPercent: null });
    expect(body.numbers.jobsDone).toBe(40);
  });
});

describe("GET /v1/insights/owner: first jobs", () => {
  const firstJob = (n: number, kept: number) => ({
    job_id: job(n),
    job_type_name: "Rekey",
    tech_id: ANN,
    tech_name: "Ann",
    closed_at: `2026-12-0${n}T15:00:00+00:00`,
    charged_cents: 10000,
    kept_cents: kept,
  });

  it("given 3 jobs done ever, then `firstJobs` has those 3, last closed first, the sums and 7 to go", async () => {
    const body = await read({
      ...december,
      jobs_ever: 3,
      first_jobs: [firstJob(1, 5000), firstJob(3, 6000), firstJob(2, 9000)],
    });

    expect(body.firstJobs).toMatchObject({
      jobsDone: 3,
      jobsToGo: 7,
      chargedCents: 30000,
      keptCents: 20000,
      mostKeptJobId: job(2),
    });
    expect(body.firstJobs?.jobs.map((one) => one.jobId)).toEqual([job(3), job(2), job(1)]);
    expect(body.firstJobs?.jobs[0]).toEqual({
      jobId: job(3),
      jobTypeName: "Rekey",
      techId: ANN,
      techName: "Ann",
      closedAt: "2026-12-03T15:00:00.000Z",
      keptCents: 6000,
    });
  });

  it("given two first jobs that kept the same, or only one job, then none kept the most", async () => {
    const tie = await read({
      ...december,
      jobs_ever: 2,
      first_jobs: [firstJob(1, 5000), firstJob(2, 5000)],
    });
    const one = await read({ ...december, jobs_ever: 1, first_jobs: [firstJob(1, 5000)] });

    expect(tie.firstJobs).toMatchObject({ jobsDone: 2, mostKeptJobId: null });
    expect(one.firstJobs).toMatchObject({ jobsDone: 1, mostKeptJobId: null });
  });

  it("given first jobs that all kept 0 or less, then none kept the most", async () => {
    const body = await read({
      ...december,
      jobs_ever: 2,
      first_jobs: [firstJob(1, 0), firstJob(2, -600)],
    });

    expect(body.firstJobs?.mostKeptJobId).toBeNull();
  });

  it("given 10 jobs done ever, then `firstJobs` is null", async () => {
    const body = await read({ ...december, jobs_ever: 10 });

    expect(body.firstJobs).toBeNull();
  });

  it("given no job ever, then every list is empty, every title says `no_jobs` or `nothing_kept`, and 10 to go", async () => {
    const body = await read(noJobs);

    expect(body.whereMoneyWent).toMatchObject({ title: { kind: "nothing_kept" }, bestMonth: null });
    expect(body.jobTypes).toEqual({ title: { kind: "no_jobs" }, mostDoneIds: [], rows: [] });
    expect(body.techs).toEqual({ title: { kind: "no_jobs" }, rows: [] });
    expect(body.busyHours.title).toEqual({ kind: "no_jobs" });
    expect(body.areas).toEqual({ title: { kind: "no_jobs" }, rows: [] });
    expect(body.leadSources).toEqual({ title: { kind: "no_jobs" }, rows: [] });
    expect(body.payments.rows).toEqual([]);
    expect(body.gotAway).toMatchObject({ jobs: 0, byReason: [] });
    expect(body.firstJobs).toMatchObject({ jobsDone: 0, jobsToGo: 10, jobs: [] });
  });
});

describe("GET /v1/insights/owner: permissions and privacy", () => {
  it("given an owner, when they ask one tech's month, then the database gets the caller, the business, the month and the tech", async () => {
    const { get, db } = setup(daniDecember);

    await get(`businessId=${BUSINESS}&month=2026-12&techId=${DANI}`);
    await get(`businessId=${BUSINESS}`);

    expect(db.calls[0]).toMatchObject({ userId: OLIVE, params: [BUSINESS, "2026-12", DANI] });
    expect(db.calls[0]?.text).toContain("analytics.owner_insights($1, $2, $3)");
    expect(db.calls[1]).toMatchObject({ userId: OLIVE, params: [BUSINESS, null, null] });
  });

  it("given a person without `analytics.view_all`, then the owner numbers answer `permission_denied`", async () => {
    const { get, db } = setup();

    const response = await get(`businessId=${BUSINESS}`, "ann");

    expect(response.status).toBe(403);
    expect((await errorOf(response)).code).toBe("permission_denied");
    expect(db.calls).toHaveLength(0);
  });

  it("given a person who lost `analytics.view_all` after the token was issued, then the answer is 403 `permission_denied`", async () => {
    const { get } = setup(december, true);

    const response = await get();

    expect(response.status).toBe(403);
    const text = await response.text();
    expect(JSON.parse(text).error.code).toBe("permission_denied");
    expect(text).not.toMatch(/reads the owner numbers/);
  });

  it("given a person who is not in the business, or was removed after the token, then the answer is 404 `not_found`", async () => {
    const outside = setup();
    const removed = setup({ outcome: "not_found" });

    const answers = [
      await outside.get(`businessId=${OTHER_BUSINESS}`),
      await removed.get(`businessId=${BUSINESS}`),
    ];

    expect(answers.map((answer) => answer.status)).toEqual([404, 404]);
    for (const answer of answers) {
      const error = await errorOf(answer);
      expect(error.code).toBe("not_found");
      // The route's own answer, not Hono's "No such route".
      expect(error.message).not.toBe("No such route");
    }
    expect(outside.db.calls).toHaveLength(0);
  });

  it("given an answer, then it has no customer name, phone, address or cancel text", async () => {
    const body = await read({
      ...december,
      customer_name: "Carla",
      got_away: [{ ...december.got_away[0], cancel_reason: "Carla hung up" }],
      areas: [{ ...december.areas[1], address: "1 Main St" }],
      jobs_ever: 1,
      first_jobs: [
        {
          job_id: job(1),
          job_type_name: "Rekey",
          tech_id: ANN,
          tech_name: "Ann",
          closed_at: "2026-12-01T15:00:00+00:00",
          charged_cents: 10000,
          kept_cents: 5000,
          customer_phone: "+15125550100",
        },
      ],
    });

    expect(JSON.stringify(body)).not.toMatch(/Carla|Main St|\+1512/);
  });

  it.each([
    ["businessId", "businessId=nope"],
    ["techId", `businessId=${BUSINESS}&techId=nope`],
    ["month", `businessId=${BUSINESS}&month=2026-13`],
  ])("given a wrong %s, then the answer is 400 `validation_failed`", async (_, query) => {
    const { get, db } = setup();

    const response = await get(query);

    expect(response.status).toBe(400);
    expect((await errorOf(response)).code).toBe("validation_failed");
    expect(db.calls).toHaveLength(0);
  });

  // B464: the answer reaches back into year 0001, which can't be asked itself.
  it("given month `0002-01`, then `getOwnerInsights` answers 200", async () => {
    const months = ["0001-08", "0001-09", "0001-10", "0001-11", "0001-12", "0002-01"];
    const body = await read({
      ...december,
      month: "0002-01",
      is_running: false,
      through_day: 31,
      booked: [],
      months: months.map((month) => ({ month, ...none })),
    });

    expect(body.before?.month).toBe("0001-12");
    expect(body.whereMoneyWent.months[0]?.month).toBe("0001-08");
  });

  it("given a month after the current one, then the answer is 400 `validation_failed`, path month", async () => {
    const { get } = setup({ outcome: "future_month" });

    const response = await get(`businessId=${BUSINESS}&month=2027-01`);

    expect(response.status).toBe(400);
    const error = await errorOf(response);
    expect(error.code).toBe("validation_failed");
    expect(error.details?.map((detail) => detail.path)).toEqual(["month"]);
  });
});

// Spec: agent-os/specs/2026-12-26-0900-tax-on-top/b721.md (B721).
describe("GET /v1/insights/owner: tax", () => {
  const taxAnswer = (cents: number | null) => ({ ...december, tax_to_hand_over_cents: cents });

  it("R19. Given `getOwnerInsights` for the business, then `taxToHandOverCents` is the month's tax, 0 when none; for one tech, null", async () => {
    const [some, none, oneTech] = [
      await read(taxAnswer(2800)),
      await read(taxAnswer(0)),
      await read({ ...daniDecember, tax_to_hand_over_cents: null }),
    ];

    expect([some, none, oneTech].map((body) => body.taxToHandOverCents)).toEqual([2800, 0, null]);
    // B1004: a press on the kept money shows it with the tax.
    const kept = some.numbers.keptCents;
    expect([some, none, oneTech].map((body) => body.keptWithTaxCents)).toEqual([
      kept + 2800,
      kept,
      null,
    ]);
    // The money of the month stays before tax.
    expect(some.numbers).toEqual(none.numbers);
  });

  /** A booked $100 job as the database answers it: its own rate and who keeps the tax. */
  const withTax = (
    row: ReturnType<typeof booked>,
    basisPoints: number | null,
    techSharesTax: boolean,
  ) => ({
    ...row,
    tax_basis_points: basisPoints,
    tech_shares_tax: techSharesTax,
  });
  const addedBy = async (row: ReturnType<typeof withTax>) => {
    const body = await read({ ...december, booked: [row] });
    return (body.expected?.keptCents ?? 0) - body.numbers.keptCents;
  };

  it("R20. Given a business that splits the tax and a booked $100 job at 8%, tech 40%, then the business's forecast adds $56.80, equal to a close with the same numbers", async () => {
    const row = withTax(booked(28, 10000, { tech: 40 }), 800, true);

    const body = await read({ ...december, booked: [row] });

    const closed = splitClose(
      { amountCents: 10000, parts: [], paymentMethod: "cash", taxBasisPoints: 800 },
      {
        jobPercent: null,
        jobTypePercent: null,
        techPercent: 40,
        businessPercent: null,
        techOwns: false,
        techSharesTax: true,
      },
    );
    if (!closed.ok) throw new Error(closed.error);
    const added = (body.expected?.keptCents ?? 0) - body.numbers.keptCents;
    expect(added).toBe(5680);
    expect(added).toBe(closed.value.businessShareCents);
    expect(body.keptByDay.booked.at(-1)?.keptCents).toBe(body.expected?.keptCents);
  });

  it("R21. Given a business that keeps the tax, or a booked job with no rate, then the forecast is as before", async () => {
    const job100 = booked(28, 10000, { tech: 40 });

    const added = [
      await addedBy(withTax(job100, 800, false)),
      await addedBy(withTax(job100, null, true)),
    ];

    expect(added).toEqual([6000, 6000]);
  });

  it("R22. Given an owner's own booked job with a shared tax, then the business's forecast adds the whole price", async () => {
    // The database answers 0 percent for a job of an owner.
    const added = await addedBy(withTax(booked(28, 10000, { job: 0, tech: 40 }), 800, true));

    expect(added).toBe(10000);
  });

  it("R25. Given a caller without `analytics.view_all`, then they get no month's tax", async () => {
    const response = await setup(taxAnswer(2800)).get(undefined, "ann");

    const text = await response.text();
    expect(response.status).toBe(403);
    expect(text).not.toContain("taxToHandOver");
  });
});
