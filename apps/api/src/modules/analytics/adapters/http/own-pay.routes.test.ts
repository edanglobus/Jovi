// B459 acceptance, API side: my month and my week through the app, with a fake database that answers
// raw sums in any order (supabase/tests/tech_pay_days.sql decides them).
// Spec: agent-os/specs/2026-12-23-0031-tech-pay-days
import { type ApiError, DEFAULT_TECH_PERCENT, type OwnMonth, type OwnWeek } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "../../../../app";
import { createFakeDb, dbRefused } from "../../../../platform/db";
import type { Caller } from "../../../../platform/http";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const DAN = "0193b6a0-7c00-7000-8000-0000000000a3";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OTHER_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000b";
const LOCKOUT = "0193b6a0-7c00-7000-8000-0000000000e1";
const SAFE = "0193b6a0-7c00-7000-8000-0000000000e2";
const SMART = "0193b6a0-7c00-7000-8000-0000000000e3";
const jobId = (n: number) => `0193b6a0-7c00-7000-8000-0000000000c${n}`;

const callers: Record<string, Caller> = {
  ann: { userId: ANN, businesses: { [BUSINESS]: ["job.accept", "balance.view_own"] } },
  olive: { userId: OLIVE, businesses: { [BUSINESS]: ["analytics.view_all", "balance.view_own"] } },
  dispatcher: { userId: DAN, businesses: { [BUSINESS]: ["job.view_all"] } },
};

const day = (n: number, earned: number, jobs: number, canceled = 0) => ({
  day: n,
  earnings_cents: earned,
  jobs_done: jobs,
  jobs_canceled: canceled,
});
const month = (name: string, earned = 0, jobs = 0, canceled = 0, daysWorked = 0) => ({
  month: name,
  earnings_cents: earned,
  jobs_done: jobs,
  jobs_canceled: canceled,
  days_worked: daysWorked,
});
const booked = (
  n: number,
  price: number | null,
  percents: { job?: number; jobType?: number; tech?: number } = {},
) => ({
  day: n,
  quoted_price_cents: price,
  tax_basis_points: null,
  job_percent: percents.job ?? null,
  job_type_percent: percents.jobType ?? null,
  tech_percent: percents.tech ?? null,
});
const jobType = (id: string, key: string, name: string, jobs: number, earned: number) => ({
  job_type_id: id,
  key,
  name,
  jobs_done: jobs,
  earnings_cents: earned,
});
/** A $260 job with $55 parts at 35%, as the database answers it. */
const jobLine = (n: number, closedAt: string) => ({
  job_id: jobId(n),
  job_type_name: "Lockout",
  closed_at: closedAt,
  amount_cents: 26000,
  parts_cents: 5500,
  tech_percent: 35,
  earnings_cents: 7175,
});
const jobPay = (n: number, closedAt: string) => ({
  jobId: jobId(n),
  jobTypeName: "Lockout",
  closedAt,
  amountCents: 26000,
  partsCents: 5500,
  techPercent: 35,
  earningsCents: 7175,
});

/** December 2026 read on the 22nd: what analytics.own_month answers. Only days with a job. */
const december = {
  outcome: "ok",
  time_zone: "America/New_York",
  month: "2026-12",
  is_running: true,
  through_day: 22,
  tech_percent: 35 as number | null,
  business_percent: 40 as number | null,
  tech_owns: false,
  tax_basis_points: null,
  tech_shares_tax: false,
  days: [day(5, 14350, 2), day(17, 0, 0, 1), day(18, 30150, 3)],
  // The whole month before.
  before_days: [day(10, 10000, 1, 1), day(25, 4000, 1)],
  months: [
    month("2026-07"),
    month("2026-08"),
    month("2026-09"),
    month("2026-10"),
    month("2026-11", 14000, 2, 1, 2),
    month("2026-12", 44500, 5, 1, 2),
  ],
  job_types: [
    jobType(SMART, "smart_lock_install", "Smart lock install", 4, 30800),
    jobType(SAFE, "safe_opening", "Safe opening", 2, 32400),
  ],
  // At 35, 50 (job type) and 60 (job) percent, one with no price, and one at the business's 40.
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
const finished = { ...december, is_running: false, through_day: 31, booked: [] };
const noJobs = {
  ...december,
  days: [],
  before_days: [],
  months: december.months.map((one) => month(one.month)),
  job_types: [],
  booked: [],
  jobs_ever: 0,
};

/** December 14 to 20, over: what analytics.own_week answers. */
const week = {
  outcome: "ok",
  time_zone: "America/New_York",
  from: "2026-12-14",
  to: "2026-12-20",
  is_running: false,
  through: "2026-12-20",
  jobs: [
    { day: "2026-12-18", ...jobLine(1, "2026-12-18T14:00:00+00:00") },
    { day: "2026-12-20", ...jobLine(4, "2026-12-21T04:30:00+00:00") },
    { day: "2026-12-18", ...jobLine(3, "2026-12-18T20:00:00+00:00") },
    { day: "2026-12-18", ...jobLine(2, "2026-12-18T16:00:00+00:00") },
  ],
  before_days: [
    { day: "2026-12-07", earnings_cents: 1000, jobs_done: 1 },
    { day: "2026-12-09", earnings_cents: 2000, jobs_done: 1 },
    { day: "2026-12-13", earnings_cents: 5000, jobs_done: 2 },
  ],
};
const runningWednesday = {
  ...week,
  is_running: true,
  through: "2026-12-16",
  jobs: [] as unknown[],
};

function setup({ ownMonth = december as unknown, ownWeek = week as unknown, refuse = false } = {}) {
  const db = createFakeDb((sql: string) => {
    if (refuse) throw dbRefused("only someone who sees their own balance reads their own pay");
    return [{ answer: sql.includes("own_week(") ? ownWeek : ownMonth }];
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
  const ask = (route: string, query: string, token: string) =>
    app.request(`/v1/insights/${route}?${query}`, {
      headers: { authorization: `Bearer ${token}` },
    });
  return {
    month: (query = `businessId=${BUSINESS}`, token = "ann") => ask("own-month", query, token),
    week: (query = `businessId=${BUSINESS}`, token = "ann") => ask("own-week", query, token),
  };
}

async function bodyOf<Body>(response: Response) {
  expect(response.status, await response.clone().text()).toBe(200);
  return (await response.json()) as Body;
}
const readMonth = async (ownMonth: unknown = december) =>
  bodyOf<OwnMonth>(await setup({ ownMonth }).month());
const readWeek = async (ownWeek: unknown = week) =>
  bodyOf<OwnWeek>(await setup({ ownWeek }).week());

const errorOf = async (response: Response) => {
  const { error } = (await response.json()) as ApiError;
  return [response.status, error.code];
};
/** The code alone would also be there with no such route. */
async function expectNotFound(response: Response) {
  const { error } = (await response.json()) as ApiError;
  expect([response.status, error.code, error.message]).toEqual([404, "not_found", "Not found"]);
}
const total = (values: number[]) => values.reduce((sum, value) => sum + value, 0);

describe("GET /v1/insights/own-month: money and days", () => {
  it("given a month, then its days add up to the month's earnings and jobs, to the cent", async () => {
    const { numbers, days } = await readMonth();

    expect(numbers).toEqual({
      earningsCents: 44500,
      jobsDone: 5,
      jobsCanceled: 1,
      daysWorked: 2,
      averageEarningsCents: 8900,
      earningsPerDayCents: 22250,
    });
    expect(total(days.rows.map((row) => row.earningsCents))).toBe(44500);
    expect(total(days.rows.map((row) => row.jobsDone))).toBe(5);
  });

  it("given December 22, then the month has days 1 to 22, each once, and a day with no done job has 0 jobs and 0 cents", async () => {
    const { days, isRunning, throughDay } = await readMonth();

    expect([isRunning, throughDay]).toEqual([true, 22]);
    expect(days.rows.map((row) => row.day)).toEqual(Array.from({ length: 22 }, (_, i) => i + 1));
    expect(days.rows[4]).toEqual({ day: 5, earningsCents: 14350, jobsDone: 2 });
    expect(days.rows[5]).toEqual({ day: 6, earningsCents: 0, jobsDone: 0 });
  });

  it("given a finished month, then it has every day of the month", async () => {
    const { days } = await readMonth(finished);

    expect(days.rows).toHaveLength(31);
    expect(days.rows.at(-1)).toEqual({ day: 31, earningsCents: 0, jobsDone: 0 });
  });

  it("given a day with parts that cost more than its job, then the day, the line and the month are below 0", async () => {
    const body = await readMonth({ ...december, days: [day(10, -350, 1)] });

    expect(body.numbers.earningsCents).toBe(-350);
    expect(body.days.rows[9]).toEqual({ day: 10, earningsCents: -350, jobsDone: 1 });
    expect(body.earningsByDay.month.at(-1)).toEqual({ day: 22, earningsCents: -350 });
  });

  it("given a month with no done job, then both averages and `bestDay` are null and the job type title says `no_jobs`", async () => {
    const body = await readMonth(noJobs);

    expect(body.numbers).toMatchObject({ averageEarningsCents: null, earningsPerDayCents: null });
    expect([body.days.bestDay, body.bestMonth]).toEqual([null, null]);
    expect(body.jobTypes).toEqual({ title: { kind: "no_jobs" }, rows: [] });
  });
});

describe("GET /v1/insights/own-month: month before, expected and months", () => {
  it("given December 22, then `before` is November 1 to 22; for a finished month it is the whole month before", async () => {
    const running = await readMonth();
    const whole = await readMonth(finished);

    expect(running.before).toEqual({
      month: "2026-11",
      throughDay: 22,
      numbers: {
        earningsCents: 10000,
        jobsDone: 1,
        jobsCanceled: 1,
        daysWorked: 1,
        averageEarningsCents: 10000,
        earningsPerDayCents: 10000,
      },
    });
    expect(running.earningsByDay.before).toHaveLength(30);
    expect(running.earningsByDay.before.at(-1)).toEqual({ day: 30, earningsCents: 14000 });
    expect(whole.before).toMatchObject({
      throughDay: 30,
      numbers: { earningsCents: 14000, jobsDone: 2, daysWorked: 2 },
    });
  });

  it("given a month before with no job of theirs done or canceled, then `before` is null and its line is empty", async () => {
    const none = await readMonth({ ...december, before_days: [] });
    const onlyCanceled = await readMonth({ ...december, before_days: [day(8, 0, 0, 1)] });

    expect([none.before, none.earningsByDay.before]).toEqual([null, []]);
    expect(onlyCanceled.before?.numbers).toMatchObject({ jobsDone: 0, jobsCanceled: 1 });
  });

  it("given a booked job of $200 and a tech at 35%, then expected adds $70; a job percent or a job type percent beats the tech's, as at close", async () => {
    const added = await Promise.all(
      [
        booked(28, 20000, { tech: 35 }),
        booked(28, 20000, { jobType: 50, tech: 35 }),
        booked(28, 20000, { job: 60, jobType: 50, tech: 35 }),
        booked(28, 20000),
      ].map(async (job) => {
        const { expected, numbers } = await readMonth({ ...december, booked: [job] });
        return (expected?.earningsCents ?? 0) - numbers.earningsCents;
      }),
    );

    // The last one: no percent but the business's 40.
    expect(added).toEqual([7000, 10000, 12000, 8000]);
  });

  it("given booked jobs with and without a quoted price, then expected adds only those with one and says how many", async () => {
    const { expected, earningsByDay } = await readMonth();

    expect(expected).toEqual({ earningsCents: 63500, jobsAdded: 4, jobsWithoutPrice: 1 });
    // From today on; the job of the 20th that is late counts today.
    expect(earningsByDay.booked).toHaveLength(10);
    expect(earningsByDay.booked[0]).toEqual({ day: 22, earningsCents: 47500 });
    expect(earningsByDay.booked.at(-1)).toEqual({ day: 31, earningsCents: 63500 });
  });

  it("given a finished month, then expected is null and the booked line is empty", async () => {
    const { expected, earningsByDay } = await readMonth(finished);

    expect([expected, earningsByDay.booked]).toEqual([null, []]);
  });

  it("given the line day by day, then its last day equals the month's earnings", async () => {
    const { earningsByDay, numbers } = await readMonth();

    expect(earningsByDay.month).toHaveLength(22);
    expect(earningsByDay.month[3]).toEqual({ day: 4, earningsCents: 0 });
    expect(earningsByDay.month[4]).toEqual({ day: 5, earningsCents: 14350 });
    expect(earningsByDay.month.at(-1)).toEqual({ day: 22, earningsCents: numbers.earningsCents });
  });

  it("given the 6 months, then they come oldest first, the last equals `numbers`, and an empty month has zeros", async () => {
    const shuffled = [...december.months.slice(3), ...december.months.slice(0, 3)];
    const { months, numbers } = await readMonth({ ...december, months: shuffled });

    expect(months.map((one) => one.month)).toEqual(december.months.map((one) => one.month));
    expect(months.at(-1)).toEqual({ month: "2026-12", ...numbers });
    expect(months[0]).toEqual({
      month: "2026-07",
      earningsCents: 0,
      jobsDone: 0,
      jobsCanceled: 0,
      daysWorked: 0,
      averageEarningsCents: null,
      earningsPerDayCents: null,
    });
  });

  it("given a tech with no percent of their own, then `techPercent` is the business default; with none set, `DEFAULT_TECH_PERCENT`", async () => {
    const percents = [
      (await readMonth()).techPercent,
      (await readMonth({ ...december, tech_percent: 0 })).techPercent,
      (await readMonth({ ...december, tech_percent: null })).techPercent,
      (await readMonth({ ...december, tech_percent: null, business_percent: null })).techPercent,
    ];

    expect(percents).toEqual([35, 0, 40, DEFAULT_TECH_PERCENT]);
  });

  // Spec: agent-os/specs/2026-12-25-2300-owner-no-split (B641)
  it("given an owner who does jobs, then `techPercent` is 0 whatever is set", async () => {
    expect((await readMonth({ ...december, tech_owns: true })).techPercent).toBe(0);
  });
});

describe("GET /v1/insights/own-month: naming the best and first jobs", () => {
  it("given December 18 with 3 jobs earned the most, then it is the best day, in the month and in its week", async () => {
    const { days, bestMonth } = await readMonth();
    const { bestDay } = await readWeek();

    expect([days.bestDay, bestDay, bestMonth]).toEqual([18, "2026-12-18", "2026-12"]);
  });

  it("given the day or month that earned the most has 2 jobs, then none is named", async () => {
    const ownMonth = await readMonth({
      ...december,
      days: [day(5, 14350, 3), day(18, 30150, 2)],
      months: [...december.months.slice(0, 5), month("2026-12", 44500, 2, 0, 1)],
    });
    const ownWeek = await readWeek({ ...week, jobs: week.jobs.slice(0, 3) });

    expect([ownMonth.days.bestDay, ownMonth.bestMonth, ownWeek.bestDay]).toEqual([
      null,
      null,
      null,
    ]);
  });

  it("given safe openings at $162 a job for 2 jobs and smart lock installs at $77 for 4, then safe openings come first with `isTooFew` and the title names smart lock installs with 7700", async () => {
    const { jobTypes } = await readMonth();

    expect(jobTypes.title).toEqual({
      kind: "pays_best",
      jobTypeId: SMART,
      averageEarningsCents: 7700,
    });
    expect(jobTypes.rows).toEqual([
      {
        jobTypeId: SAFE,
        key: "safe_opening",
        name: "Safe opening",
        jobsDone: 2,
        earningsCents: 32400,
        averageEarningsCents: 16200,
        isTooFew: true,
      },
      {
        jobTypeId: SMART,
        key: "smart_lock_install",
        name: "Smart lock install",
        jobsDone: 4,
        earningsCents: 30800,
        averageEarningsCents: 7700,
        isTooFew: false,
      },
    ]);
  });

  it("given only job types with under 3 jobs, then the title says `not_enough_jobs`; given none with 3 paid above 0, it is null", async () => {
    const lockouts = (jobs: number, earned: number) => ({
      ...december,
      job_types: [jobType(LOCKOUT, "lockout", "Lockout", jobs, earned)],
    });

    const titles = [
      (await readMonth(lockouts(2, 9000))).jobTypes.title,
      (await readMonth(lockouts(3, -600))).jobTypes.title,
    ];

    expect(titles).toEqual([{ kind: "not_enough_jobs" }, null]);
  });

  it("given a tech with 3 done jobs in the business, ever, then `firstJobs` has those 3, last closed first, and 7 to go", async () => {
    const first_jobs = [
      jobLine(2, "2026-12-05T16:00:00+00:00"),
      jobLine(3, "2026-12-18T16:00:00+00:00"),
      jobLine(1, "2026-11-10T16:00:00+00:00"),
    ];

    const { firstJobs } = await readMonth({ ...december, jobs_ever: 3, first_jobs });

    expect(firstJobs).toEqual({
      jobsToGo: 7,
      jobs: [
        jobPay(3, "2026-12-18T16:00:00.000Z"),
        jobPay(2, "2026-12-05T16:00:00.000Z"),
        jobPay(1, "2026-11-10T16:00:00.000Z"),
      ],
    });
  });

  it("given a tech with 10, then `firstJobs` is null", async () => {
    const { firstJobs } = await readMonth({ ...december, jobs_ever: 10 });

    expect(firstJobs).toBeNull();
  });

  it("given no done job ever, then `firstJobs` is empty with 10 to go", async () => {
    const { firstJobs } = await readMonth(noJobs);

    expect(firstJobs).toEqual({ jobsToGo: 10, jobs: [] });
  });
});

describe("GET /v1/insights/own-week", () => {
  it("given a week, then its days add up to the week and its jobs to each day, to the cent", async () => {
    const { days, earningsCents, jobsDone } = await readWeek();

    expect([earningsCents, jobsDone]).toEqual([28700, 4]);
    expect(total(days.map((one) => one.earningsCents))).toBe(earningsCents);
    expect(days.map((one) => total(one.jobs.map((job) => job.earningsCents)))).toEqual(
      days.map((one) => one.earningsCents),
    );
  });

  it("given a week, then it has 7 days, Monday first; a day with no done job, or after today, has no jobs", async () => {
    const { days, from, to, through, isRunning } = await readWeek();
    const running = await readWeek(runningWednesday);

    expect([from, to, through, isRunning]).toEqual([
      "2026-12-14",
      "2026-12-20",
      "2026-12-20",
      false,
    ]);
    expect(days.map((one) => [one.day, one.jobs.length])).toEqual([
      ["2026-12-14", 0],
      ["2026-12-15", 0],
      ["2026-12-16", 0],
      ["2026-12-17", 0],
      ["2026-12-18", 3],
      ["2026-12-19", 0],
      ["2026-12-20", 1],
    ]);
    expect(days[0]).toEqual({ day: "2026-12-14", earningsCents: 0, jobs: [] });
    expect(running.days).toHaveLength(7);
    expect(running).toMatchObject({
      isRunning: true,
      earningsCents: 0,
      jobsDone: 0,
      bestDay: null,
    });
  });

  it("given a week from December 28 to January 3, then its days go over the new year", async () => {
    const { days } = await readWeek({
      ...week,
      from: "2026-12-28",
      to: "2027-01-03",
      through: "2027-01-03",
      jobs: [{ day: "2027-01-02", ...jobLine(1, "2027-01-02T16:00:00+00:00") }],
    });

    expect(days.map((one) => one.day).slice(2, 5)).toEqual([
      "2026-12-30",
      "2026-12-31",
      "2027-01-01",
    ]);
    expect(days[5]?.jobs).toHaveLength(1);
  });

  it("given two jobs on one day, then the last closed is first", async () => {
    const { days } = await readWeek();

    expect(days[4]?.jobs).toEqual([
      jobPay(3, "2026-12-18T20:00:00.000Z"),
      jobPay(2, "2026-12-18T16:00:00.000Z"),
      jobPay(1, "2026-12-18T14:00:00.000Z"),
    ]);
  });

  it("given Wednesday in a running week, then `before` is Monday to Wednesday of the week before", async () => {
    const { before } = await readWeek(runningWednesday);

    expect(before).toEqual({
      from: "2026-12-07",
      through: "2026-12-09",
      earningsCents: 3000,
      jobsDone: 2,
    });
  });

  it("given a finished week, then `before` is the whole week before; with no done job in it, `before` is null", async () => {
    const whole = await readWeek();
    const none = await readWeek({ ...week, before_days: [] });

    expect(whole.before).toEqual({
      from: "2026-12-07",
      through: "2026-12-13",
      earningsCents: 8000,
      jobsDone: 4,
    });
    expect(none.before).toBeNull();
  });

  it("given a running week whose week before had jobs only on later days, then `before` has zeros and is not null", async () => {
    const { before } = await readWeek({
      ...runningWednesday,
      before_days: week.before_days.slice(2),
    });

    expect(before).toMatchObject({ earningsCents: 0, jobsDone: 0 });
  });
});

describe("GET /v1/insights/own-month and own-week: permissions, privacy and input", () => {
  it.each(["ann", "olive"])(
    "given %s asks for another tech's numbers, then the answer is 404, for the month and the week, also for an owner",
    async (token) => {
      const api = setup();
      const query = `businessId=${BUSINESS}&techId=${DAN}`;

      const answers = [await api.month(query, token), await api.week(query, token)];

      for (const response of answers) await expectNotFound(response);
    },
  );

  it.each([ANN, ANN.toUpperCase()])(
    "given a tech asks with their own `techId` (%s), then the answer is the same as without it",
    async (techId) => {
      const api = setup();
      const query = `businessId=${BUSINESS}&techId=${techId}`;

      const ownMonth = await bodyOf<OwnMonth>(await api.month(query));
      const ownWeek = await bodyOf<OwnWeek>(await api.week(query));

      expect(ownMonth).toEqual(await readMonth());
      expect(ownWeek).toEqual(await readWeek());
    },
  );

  it("given a person without `balance.view_own`, or who lost it after the token was issued, then the answer is 403 `permission_denied`", async () => {
    const query = `businessId=${BUSINESS}`;
    const [api, refused] = [setup(), setup({ refuse: true })];

    const answers = [
      await errorOf(await api.month(query, "dispatcher")),
      await errorOf(await api.week(query, "dispatcher")),
      await errorOf(await refused.month()),
      await errorOf(await refused.week()),
    ];

    expect(answers).toEqual(Array(4).fill([403, "permission_denied"]));
  });

  it("given a person who is not in the business, or was removed after the token, then the answer is 404 `not_found`", async () => {
    const query = `businessId=${OTHER_BUSINESS}`;
    const gone = { outcome: "not_found" };
    const [api, removed] = [setup(), setup({ ownMonth: gone, ownWeek: gone })];

    const answers = [
      await api.month(query),
      await api.week(query),
      await removed.month(),
      await removed.week(),
    ];

    for (const response of answers) await expectNotFound(response);
  });

  it("given an answer, then it has no customer name, phone, address, cancel text or other tech", async () => {
    const extra = {
      customer_name: "Carla",
      phone: "+15554590001",
      address: "1 Main St",
      cancel_reason: "hung up",
      tech_id: DAN,
    };
    const line = { ...jobLine(1, "2026-12-18T16:00:00+00:00"), ...extra };

    const ownMonth = await readMonth({ ...december, ...extra, jobs_ever: 1, first_jobs: [line] });
    const ownWeek = await readWeek({
      ...week,
      ...extra,
      jobs: [{ day: "2026-12-18", ...line }],
    });

    expect(ownMonth.firstJobs?.jobs).toHaveLength(1);
    expect(ownWeek.days[4]?.jobs).toHaveLength(1);
    expect(JSON.stringify([ownMonth, ownWeek])).not.toMatch(
      /Carla|\+1555|Main St|hung up|0000000000a3/,
    );
  });

  it("given a wrong businessId, techId, month or day (February 30, year 0001), then the answer is 400 `validation_failed`", async () => {
    const api = setup();
    const own = `businessId=${BUSINESS}`;

    const answers = [
      await errorOf(await api.month("businessId=nope")),
      await errorOf(await api.week("businessId=nope")),
      await errorOf(await api.month(`${own}&techId=nope`)),
      await errorOf(await api.week(`${own}&techId=nope`)),
      await errorOf(await api.month(`${own}&month=2026-13`)),
      await errorOf(await api.month(`${own}&month=0001-03`)),
      await errorOf(await api.week(`${own}&day=2026-02-30`)),
      await errorOf(await api.week(`${own}&day=0001-06-01`)),
    ];

    expect(answers).toEqual(Array(8).fill([400, "validation_failed"]));
  });

  it("given a month after the current one, or a week that starts after today, then the answer is 400 with path `month` or `day`", async () => {
    const api = setup({
      ownMonth: { outcome: "future_month" },
      ownWeek: { outcome: "future_week" },
    });
    const own = `businessId=${BUSINESS}`;

    const answers = await Promise.all(
      [await api.month(`${own}&month=2099-01`), await api.week(`${own}&day=2099-01-05`)].map(
        async (response) => {
          const { error } = (await response.json()) as ApiError;
          return [response.status, error.code, error.details?.map((detail) => detail.path)];
        },
      ),
    );

    expect(answers).toEqual([
      [400, "validation_failed", ["month"]],
      [400, "validation_failed", ["day"]],
    ]);
  });
});

// Spec: agent-os/specs/2026-12-26-0900-tax-on-top/b721.md (B721).
describe("GET /v1/insights/own-month: expected with tax", () => {
  const addedBy = async (basisPoints: number | null, techSharesTax: boolean) => {
    const row = {
      ...booked(28, 10000, { tech: 40 }),
      tax_basis_points: basisPoints,
      tech_shares_tax: techSharesTax,
    };
    const { expected, numbers } = await readMonth({ ...december, booked: [row] });
    return (expected?.earningsCents ?? 0) - numbers.earningsCents;
  };

  it("R20. Given a business that splits the tax and a booked $100 job at 8%, tech 40%, then the tech's forecast adds $43.20", async () => {
    const added = await addedBy(800, true);

    expect(added).toBe(4320);
  });

  it("R21. Given a business that keeps the tax, or a booked job with no rate, then the tech's forecast is as before", async () => {
    const added = [await addedBy(800, false), await addedBy(null, true)];

    expect(added).toEqual([4000, 4000]);
  });
});
