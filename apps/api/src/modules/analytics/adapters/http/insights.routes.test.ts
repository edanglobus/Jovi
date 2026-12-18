// B26 acceptance, API side: GET /v1/insights/month through the app, with a fake database.
// The numbers themselves are decided by analytics.month_numbers (supabase/tests/month_numbers.sql).
// Spec: agent-os/specs/2026-12-14-2035-monthly-insights
import { type ApiError, DAY_HOURS, MAX_MONTHLY_GOAL_CENTS, WEEKDAYS } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "../../../../app";
import { createFakeDb, dbRefused } from "../../../../platform/db";
import type { Caller } from "../../../../platform/http";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OTHER_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000b";
const CAR_LOCKOUT = "0193b6a0-7c00-7000-8000-0000000000e1";
const REKEY = "0193b6a0-7c00-7000-8000-0000000000e2";

const callers: Record<string, Caller> = {
  olive: { userId: OLIVE, businesses: { [BUSINESS]: ["analytics.view_all", "job.view_all"] } },
  ann: { userId: ANN, businesses: { [BUSINESS]: ["job.accept", "job.update_status"] } },
};

const empty = {
  revenue_cents: 0,
  jobs_done: 0,
  jobs_canceled: 0,
  average_cents: null,
  cancel_rate_basis_points: null,
  business_profit_cents: 0,
  earnings_cents: null,
};

const businessAnswer = {
  time_zone: "America/New_York",
  month: "2026-10",
  scope: "business",
  current: {
    revenue_cents: 40000,
    jobs_done: 3,
    jobs_canceled: 2,
    average_cents: 13333,
    cancel_rate_basis_points: 4000,
    business_profit_cents: 23500,
    earnings_cents: null,
  },
  previous: {
    ...empty,
    revenue_cents: 9000,
    jobs_done: 2,
    average_cents: 4500,
    cancel_rate_basis_points: 0,
    business_profit_cents: 5400,
  },
  my_month: null,
};

const ownAnswer = {
  time_zone: "America/New_York",
  month: "2026-10",
  scope: "own",
  current: {
    revenue_cents: 35000,
    jobs_done: 2,
    jobs_canceled: 1,
    average_cents: 17500,
    cancel_rate_basis_points: 3333,
    business_profit_cents: null,
    earnings_cents: 13700,
  },
  previous: { ...empty, business_profit_cents: null, earnings_cents: 0 },
  my_month: {
    average_earnings_cents: 6850,
    best_days: [0, 0, 0, 0, 0, 0, 13700],
    by_job_type: [{ job_type_id: CAR_LOCKOUT, name: "Car lockout", earnings_cents: 13700 }],
    goal_cents: null,
  },
};

function setup(answer: unknown = businessAnswer, refuse = false) {
  const db = createFakeDb(() => {
    if (refuse) throw dbRefused("only a member of the business reads its numbers");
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
  const get = (query: string, token = "olive") =>
    app.request(`/v1/insights/month?${query}`, { headers: { authorization: `Bearer ${token}` } });
  return { get, db };
}

const errorOf = async (response: Response) => ((await response.json()) as ApiError).error;

describe("GET /v1/insights/month", () => {
  it("given jobs done in a month, when the owner asks that month, then the answer carries revenue, jobs done and the numbers the database decided", async () => {
    const { get, db } = setup();

    const response = await get(`businessId=${BUSINESS}&month=2026-10`);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      timeZone: "America/New_York",
      month: "2026-10",
      scope: "business",
      current: {
        revenueCents: 40000,
        jobsDone: 3,
        jobsCanceled: 2,
        averageCents: 13333,
        cancelRateBasisPoints: 4000,
        businessProfitCents: 23500,
        earningsCents: null,
      },
      previous: {
        revenueCents: 9000,
        jobsDone: 2,
        jobsCanceled: 0,
        averageCents: 4500,
        cancelRateBasisPoints: 0,
        businessProfitCents: 5400,
        earningsCents: null,
      },
      myMonth: null,
    });
    expect(db.calls[0]).toMatchObject({ userId: OLIVE, params: [BUSINESS, "2026-10"] });
    expect(db.calls[0]?.text).toContain("analytics.month_numbers($1, $2)");
  });

  it("given no job closed in the month, when the month is read, then all counts and sums are 0 and average and cancel rate are null", async () => {
    const { get } = setup({ ...businessAnswer, current: empty, previous: empty });

    const response = await get(`businessId=${BUSINESS}&month=2026-06`);

    expect(response.status).toBe(200);
    const body = (await response.json()) as { current: Record<string, unknown> };
    expect(body.current).toEqual({
      revenueCents: 0,
      jobsDone: 0,
      jobsCanceled: 0,
      averageCents: null,
      cancelRateBasisPoints: null,
      businessProfitCents: 0,
      earningsCents: null,
    });
  });

  it("given no month asked, when the month is read, then the database is asked for the business's current month (null) and its month comes back", async () => {
    const { get, db } = setup({ ...businessAnswer, month: "2026-12" });

    const response = await get(`businessId=${BUSINESS}`);

    expect(response.status).toBe(200);
    expect(((await response.json()) as { month: string }).month).toBe("2026-12");
    expect(db.calls[0]).toMatchObject({ userId: OLIVE, params: [BUSINESS, null] });
  });

  it("given a month, when it is read, then the answer also holds the month before", async () => {
    const { get } = setup();

    const response = await get(`businessId=${BUSINESS}&month=2026-10`);

    const body = (await response.json()) as { previous: { revenueCents: number } };
    expect(body.previous.revenueCents).toBe(9000);
  });

  it("given a tech, when they ask a month, then scope is own, earnings is their own and business profit is null", async () => {
    const { get, db } = setup(ownAnswer);

    const response = await get(`businessId=${BUSINESS}&month=2026-10`, "ann");

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      scope: "own",
      current: { revenueCents: 35000, earningsCents: 13700, businessProfitCents: null },
    });
    expect(db.calls[0]).toMatchObject({ userId: ANN, params: [BUSINESS, "2026-10"] });
  });

  it("given an owner (analytics.view_all), when they ask a month, then scope is business and earnings is null", async () => {
    const { get } = setup();

    const response = await get(`businessId=${BUSINESS}&month=2026-10`);

    expect(await response.json()).toMatchObject({
      scope: "business",
      current: { earningsCents: null, businessProfitCents: 23500 },
    });
  });

  it("given someone not in the business, when they ask, then the answer is 404 not_found and the database is not asked", async () => {
    const { get, db } = setup();

    const response = await get(`businessId=${OTHER_BUSINESS}&month=2026-10`);

    expect(response.status).toBe(404);
    const error = await errorOf(response);
    expect(error.code).toBe("not_found");
    // The route's own answer, not Hono's "No such route".
    expect(error.message).not.toBe("No such route");
    expect(db.calls).toHaveLength(0);
  });

  it("given a token that still names the business but the database refuses (42501, removed since), when they ask, then the answer is 404 not_found with no database words", async () => {
    const { get } = setup(businessAnswer, true);

    const response = await get(`businessId=${BUSINESS}&month=2026-10`);

    expect(response.status).toBe(404);
    const text = await response.text();
    expect(JSON.parse(text).error.code).toBe("not_found");
    expect(JSON.parse(text).error.message).not.toBe("No such route");
    expect(text).not.toMatch(/reads its numbers/);
  });

  it.each([
    ["a month not in yyyy-mm", `businessId=${BUSINESS}&month=2026-13`],
    ["a month with a day", `businessId=${BUSINESS}&month=2026-10-01`],
    ["year 0000 (the database refuses it too)", `businessId=${BUSINESS}&month=0000-01`],
    ["a bad businessId", "businessId=nope&month=2026-10"],
  ])("given %s, when asked, then the answer is 400 validation_failed", async (_, query) => {
    const { get, db } = setup();

    const response = await get(query);

    expect(response.status).toBe(400);
    expect((await errorOf(response)).code).toBe("validation_failed");
    expect(db.calls).toHaveLength(0);
  });
  // B144: Tech "My month". The numbers are decided by analytics.month_numbers (month_numbers.sql).
  it("given a tech with 3 done jobs in the month, when they ask the month, then myMonth carries the average earnings, best days and job types the database decided", async () => {
    const answer = {
      ...ownAnswer,
      my_month: {
        average_earnings_cents: 9660,
        best_days: [0, 5000, 0, 0, 0, 20000, 3980],
        by_job_type: [
          { job_type_id: CAR_LOCKOUT, name: "Car lockout", earnings_cents: 23980 },
          { job_type_id: REKEY, name: "Rekey", earnings_cents: 5000 },
        ],
        goal_cents: null,
      },
    };
    const { get } = setup(answer);

    const response = await get(`businessId=${BUSINESS}&month=2026-10`, "ann");

    expect(response.status).toBe(200);
    const body = (await response.json()) as { scope: string; myMonth: unknown };
    expect(body.scope).toBe("own");
    expect(body.myMonth).toEqual({
      averageEarningsCents: 9660,
      bestDays: [0, 5000, 0, 0, 0, 20000, 3980],
      byJobType: [
        { jobTypeId: CAR_LOCKOUT, name: "Car lockout", earningsCents: 23980 },
        { jobTypeId: REKEY, name: "Rekey", earningsCents: 5000 },
      ],
      goalCents: null,
    });
  });

  it("given a tech with no done job in the month, when they ask the month, then averageEarningsCents is null, bestDays is seven 0s and byJobType is empty", async () => {
    const answer = {
      ...ownAnswer,
      current: { ...empty, business_profit_cents: null },
      my_month: {
        average_earnings_cents: null,
        best_days: [0, 0, 0, 0, 0, 0, 0],
        by_job_type: [],
        goal_cents: null,
      },
    };
    const { get } = setup(answer);

    const response = await get(`businessId=${BUSINESS}&month=2026-06`, "ann");

    expect(response.status).toBe(200);
    expect(((await response.json()) as { myMonth: unknown }).myMonth).toEqual({
      averageEarningsCents: null,
      bestDays: [0, 0, 0, 0, 0, 0, 0],
      byJobType: [],
      goalCents: null,
    });
  });

  it("given an owner (analytics.view_all), when they ask a month, then myMonth is null and the owner answer is unchanged", async () => {
    const { get } = setup();

    const response = await get(`businessId=${BUSINESS}&month=2026-10`);

    const body = (await response.json()) as { myMonth: unknown; scope: string };
    expect(body.scope).toBe("business");
    expect(body.myMonth).toBeNull();
  });

  it("given a month asked, when the answer comes, then the month before has no myMonth of its own", async () => {
    const { get } = setup(ownAnswer);

    const response = await get(`businessId=${BUSINESS}&month=2026-10`, "ann");

    const body = (await response.json()) as { previous: Record<string, unknown> };
    expect(body.previous).not.toHaveProperty("myMonth");
    expect(body.previous).not.toHaveProperty("bestDays");
    expect(body.previous).not.toHaveProperty("byJobType");
  });

  it("given a database answer with six best days, when it is read, then the API does not pass it on", async () => {
    const answer = {
      ...ownAnswer,
      my_month: { ...ownAnswer.my_month, best_days: [0, 0, 0, 0, 0, 0] },
    };
    const { get } = setup(answer);

    const response = await get(`businessId=${BUSINESS}&month=2026-10`, "ann");

    expect(response.status).toBe(500);
  });
});

// B159 acceptance, API side: a tech's personal monthly goal. Storing and reading the goal is
// decided by analytics.set_monthly_goal and analytics.month_numbers (supabase/tests/monthly_goal.sql).
// Spec: agent-os/specs/2026-12-15-0110-monthly-goal
const AL = "0193b6a0-7c00-7000-8000-0000000000a2";

const goalCallers: Record<string, Caller> = {
  ...callers,
  al: { userId: AL, businesses: { [BUSINESS]: ["job.accept", "job.update_status"] } },
  annInTwo: {
    userId: ANN,
    businesses: {
      [BUSINESS]: ["job.accept", "job.update_status"],
      [OTHER_BUSINESS]: ["job.accept", "job.update_status"],
    },
  },
};

function goalSetup(answer: (text: string, params: readonly unknown[]) => unknown, refuse = false) {
  const db = createFakeDb((text, params) => {
    if (refuse) throw dbRefused("only a member of the business sets a goal");
    return [{ answer: answer(text, params) }];
  });
  const app = createApp({
    logger: createLogger("fatal"),
    errorReporter: createFakeErrorReporter(),
    verifyToken: async (token) => {
      const found = goalCallers[token];
      if (!found) throw new Error("unknown test token");
      return found;
    },
    db,
  });
  const put = (body: unknown, token = "ann") =>
    app.request("/v1/insights/goal", {
      method: "PUT",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
  const get = (query: string, token = "ann") =>
    app.request(`/v1/insights/month?${query}`, { headers: { authorization: `Bearer ${token}` } });
  return { put, get, db };
}

// The database's answer to set_monthly_goal: it stores the goal given.
const stored = (_text: string, params: readonly unknown[]) => ({
  outcome: "ok",
  goal_cents: params[1],
});

const ownWithGoal = (goal: number | null) => ({
  ...ownAnswer,
  my_month: { ...ownAnswer.my_month, goal_cents: goal },
});

describe("PUT /v1/insights/goal", () => {
  it("given a tech of the business, when they set a goal of 450000 cents, then the answer is 200 with goalCents 450000 and it is stored for them in that business", async () => {
    const { put, db } = goalSetup(stored);

    const response = await put({ businessId: BUSINESS, goalCents: 450000 });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ goalCents: 450000 });
    expect(db.calls).toHaveLength(1);
    expect(db.calls[0]).toMatchObject({ userId: ANN, params: [BUSINESS, 450000] });
    expect(db.calls[0]?.text).toContain("analytics.set_monthly_goal($1, $2)");
  });

  it("given a tech with a goal, when they set 500000, then the one stored goal becomes 500000 (no second row)", async () => {
    const { put, db } = goalSetup(stored);
    await put({ businessId: BUSINESS, goalCents: 450000 });

    const response = await put({ businessId: BUSINESS, goalCents: 500000 });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ goalCents: 500000 });
    // Each set is one upsert call on the database, never an insert of its own.
    expect(db.calls.map((call) => call.params)).toEqual([
      [BUSINESS, 450000],
      [BUSINESS, 500000],
    ]);
    expect(db.calls.every((call) => call.text.includes("analytics.set_monthly_goal"))).toBe(true);
  });

  it("given the same goal set twice, when the tech sets it again, then the answer is the same", async () => {
    const { put } = goalSetup(stored);

    const first = await put({ businessId: BUSINESS, goalCents: 450000 });
    const second = await put({ businessId: BUSINESS, goalCents: 450000 });

    expect(await first.json()).toEqual(await second.json());
    expect(second.status).toBe(200);
  });

  it.each([
    ["a goal of 0", 0],
    ["a negative goal", -100],
    ["a fraction of a cent", 4500.5],
    ["more than MAX_MONTHLY_GOAL_CENTS", MAX_MONTHLY_GOAL_CENTS + 1],
    ["a goal sent as text", "450000"],
  ])(
    "given %s, when the tech sets it, then the answer is 400 validation_failed and nothing is stored",
    async (_, goalCents) => {
      const { put, db } = goalSetup(stored);

      const response = await put({ businessId: BUSINESS, goalCents });

      expect(response.status).toBe(400);
      expect((await errorOf(response)).code).toBe("validation_failed");
      expect(db.calls).toHaveLength(0);
    },
  );

  it("given a goal of exactly MAX_MONTHLY_GOAL_CENTS, when the tech sets it, then it is stored", async () => {
    const { put } = goalSetup(stored);

    const response = await put({ businessId: BUSINESS, goalCents: MAX_MONTHLY_GOAL_CENTS });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ goalCents: MAX_MONTHLY_GOAL_CENTS });
  });

  it.each([
    ["no businessId", { goalCents: 450000 }],
    ["a wrong businessId", { businessId: "nope", goalCents: 450000 }],
  ])(
    "given a body with %s, when the tech sets a goal, then the answer is 400 validation_failed",
    async (_, body) => {
      const { put, db } = goalSetup(stored);

      const response = await put(body);

      expect(response.status).toBe(400);
      expect((await errorOf(response)).code).toBe("validation_failed");
      expect(db.calls).toHaveLength(0);
    },
  );

  it("given someone not in the business, when they set a goal, then the answer is 404 not_found and nothing is stored", async () => {
    const { put, db } = goalSetup(stored);

    const response = await put({ businessId: OTHER_BUSINESS, goalCents: 450000 });

    expect(response.status).toBe(404);
    const error = await errorOf(response);
    expect(error.code).toBe("not_found");
    expect(error.message).not.toBe("No such route");
    expect(db.calls).toHaveLength(0);
  });

  it("given someone no longer active in the business (the database answers not_found), when they set a goal, then the answer is 404 not_found", async () => {
    const { put } = goalSetup(() => ({ outcome: "not_found" }));

    const response = await put({ businessId: BUSINESS, goalCents: 450000 });

    expect(response.status).toBe(404);
    const error = await errorOf(response);
    expect(error.code).toBe("not_found");
    expect(error.message).not.toBe("No such route");
  });

  it("given someone no longer active in the business (the database refuses, 42501), when they set a goal, then the answer is 404 not_found with no database words", async () => {
    const { put } = goalSetup(stored, true);

    const response = await put({ businessId: BUSINESS, goalCents: 450000 });

    expect(response.status).toBe(404);
    const text = await response.text();
    expect(JSON.parse(text).error.code).toBe("not_found");
    expect(text).not.toMatch(/sets a goal/);
  });
});

describe("GET /v1/insights/month, myMonth.goalCents", () => {
  it("given a tech with a goal of 450000, when they ask any month, then myMonth.goalCents is 450000", async () => {
    const { get } = goalSetup(() => ownWithGoal(450000));

    const now = await get(`businessId=${BUSINESS}&month=2026-10`);
    const past = await get(`businessId=${BUSINESS}&month=2025-01`);

    expect(now.status).toBe(200);
    expect(((await now.json()) as { myMonth: { goalCents: unknown } }).myMonth.goalCents).toBe(
      450000,
    );
    expect(((await past.json()) as { myMonth: { goalCents: unknown } }).myMonth.goalCents).toBe(
      450000,
    );
  });

  it("given a tech with no goal, when they ask a month, then myMonth.goalCents is null", async () => {
    const { get } = goalSetup(() => ownWithGoal(null));

    const response = await get(`businessId=${BUSINESS}&month=2026-10`);

    expect(response.status).toBe(200);
    const body = (await response.json()) as { myMonth: Record<string, unknown> };
    expect(body.myMonth).toHaveProperty("goalCents", null);
  });

  it("given two techs of one business with different goals, when each asks, then each gets only their own goal", async () => {
    // The database answers for the caller it runs as: Ann 450000, Al 300000.
    let caller = "";
    const { get, db } = goalSetup(() => ownWithGoal(caller === ANN ? 450000 : 300000));
    const ask = async (token: string, userId: string) => {
      caller = userId;
      const response = await get(`businessId=${BUSINESS}&month=2026-10`, token);
      return ((await response.json()) as { myMonth: { goalCents: unknown } }).myMonth.goalCents;
    };

    const ann = await ask("ann", ANN);
    const al = await ask("al", AL);

    expect([ann, al]).toEqual([450000, 300000]);
    expect(db.calls.map((call) => call.userId)).toEqual([ANN, AL]);
  });

  it("given a tech with a goal in business A, when they ask business B, then myMonth.goalCents is null (or B's own goal)", async () => {
    const { get, db } = goalSetup((_text, params) =>
      ownWithGoal(params[0] === BUSINESS ? 450000 : null),
    );

    const response = await get(`businessId=${OTHER_BUSINESS}&month=2026-10`, "annInTwo");

    expect(response.status).toBe(200);
    expect(((await response.json()) as { myMonth: { goalCents: unknown } }).myMonth.goalCents).toBe(
      null,
    );
    expect(db.calls[0]).toMatchObject({ userId: ANN, params: [OTHER_BUSINESS, "2026-10"] });
  });

  it("given an owner (analytics.view_all), when they ask a month, then myMonth is null as before and no goal of a tech shows", async () => {
    const { get } = goalSetup(() => businessAnswer);

    const response = await get(`businessId=${BUSINESS}&month=2026-10`, "olive");

    expect(response.status).toBe(200);
    const text = await response.text();
    expect(JSON.parse(text).myMonth).toBeNull();
    expect(text).not.toContain("goalCents");
  });

  it("given a database answer with no goal_cents in my_month, when it is read, then the API does not pass it on", async () => {
    const { goal_cents: _, ...noGoal } = ownAnswer.my_month;
    const { get } = goalSetup(() => ({ ...ownAnswer, my_month: noGoal }));

    const response = await get(`businessId=${BUSINESS}&month=2026-10`);

    expect(response.status).toBe(500);
  });
});

// B191 acceptance, API side: GET /v1/insights/breakdowns through the app, with a fake database.
// The numbers, the order and the highlights are decided by analytics.month_breakdowns
// (supabase/tests/month_breakdowns.sql); the API checks the answer's shape and passes it on.
// Spec: agent-os/specs/2026-12-15-1125-month-breakdowns
const DANI = "0193b6a0-7c00-7000-8000-0000000000a3";
const AC_SERVICE = "0193b6a0-7c00-7000-8000-0000000000e3";

const zeroWeekdays = () =>
  Array.from({ length: WEEKDAYS }, (_, weekday) => ({ weekday, jobs_done: 0, revenue_cents: 0 }));
const zeroHours = () =>
  Array.from({ length: DAY_HOURS }, (_, hour) => ({ hour, jobs_done: 0, revenue_cents: 0 }));

const trend = [
  { month: "2026-06", revenue_cents: 0 },
  { month: "2026-07", revenue_cents: 1210000 },
  { month: "2026-08", revenue_cents: 1390000 },
  { month: "2026-09", revenue_cents: 1550000 },
  { month: "2026-10", revenue_cents: 1644600 },
  { month: "2026-11", revenue_cents: 1842000 },
];

const breakdownsAnswer = {
  time_zone: "America/New_York",
  month: "2026-11",
  scope: "business",
  revenue_by_month: trend,
  best_month: "2026-11",
  profit_by_job_type: [
    { job_type_id: AC_SERVICE, name: "AC service call", jobs_done: 54, profit_cents: 421000 },
    { job_type_id: CAR_LOCKOUT, name: "Car lockout", jobs_done: 40, profit_cents: 298000 },
    { job_type_id: REKEY, name: "Rekey", jobs_done: 30, profit_cents: 298000 },
  ],
  by_tech: [
    { tech_id: DANI, name: "Dani", jobs_done: 58, revenue_cents: 754000 },
    { tech_id: ANN, name: "Ann", jobs_done: 50, revenue_cents: 700000 },
    { tech_id: null, name: null, jobs_done: 1, revenue_cents: 388000 },
  ],
  // B192 lists, B191 tests only carry them (no payment highlight: one method).
  by_payment_method: [
    { method: "cash", jobs_done: 109, revenue_cents: 1842000, collected_by_techs_cents: 1454000 },
  ],
  by_lead_source: [{ lead_source: null, jobs_done: 109, revenue_cents: 1842000 }],
  by_weekday: zeroWeekdays(),
  by_hour: zeroHours(),
  highlights: [
    {
      kind: "top_job_type",
      job_type_id: AC_SERVICE,
      name: "AC service call",
      profit_cents: 421000,
      jobs_done: 54,
      share_basis_points: 3800,
    },
    {
      kind: "top_tech",
      tech_id: DANI,
      name: "Dani",
      revenue_cents: 754000,
      jobs_done: 58,
      share_basis_points: 4100,
    },
    { kind: "best_month", month: "2026-11", revenue_cents: 1842000 },
  ],
};

const ownBreakdowns = {
  ...breakdownsAnswer,
  scope: "own",
  profit_by_job_type: null,
  by_tech: [{ tech_id: ANN, name: "Ann", jobs_done: 50, revenue_cents: 700000 }],
  highlights: [],
};

function breakdownsSetup(answer: unknown = breakdownsAnswer, refuse = false) {
  const db = createFakeDb(() => {
    if (refuse) throw dbRefused("only a member of the business reads its breakdowns");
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
  const get = (query: string, token = "olive") =>
    app.request(`/v1/insights/breakdowns?${query}`, {
      headers: { authorization: `Bearer ${token}` },
    });
  return { get, db };
}

describe("GET /v1/insights/breakdowns", () => {
  it("given done jobs in November 2026 and the 5 months before, when the owner asks 2026-11, then the answer carries revenueByMonth June to November, profit by job type, by tech and highlights the database decided", async () => {
    const { get, db } = breakdownsSetup();

    const response = await get(`businessId=${BUSINESS}&month=2026-11`);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      timeZone: "America/New_York",
      month: "2026-11",
      scope: "business",
      revenueByMonth: [
        { month: "2026-06", revenueCents: 0 },
        { month: "2026-07", revenueCents: 1210000 },
        { month: "2026-08", revenueCents: 1390000 },
        { month: "2026-09", revenueCents: 1550000 },
        { month: "2026-10", revenueCents: 1644600 },
        { month: "2026-11", revenueCents: 1842000 },
      ],
      bestMonth: "2026-11",
      profitByJobType: [
        { jobTypeId: AC_SERVICE, name: "AC service call", jobsDone: 54, profitCents: 421000 },
        { jobTypeId: CAR_LOCKOUT, name: "Car lockout", jobsDone: 40, profitCents: 298000 },
        { jobTypeId: REKEY, name: "Rekey", jobsDone: 30, profitCents: 298000 },
      ],
      byTech: [
        { techId: DANI, name: "Dani", jobsDone: 58, revenueCents: 754000 },
        { techId: ANN, name: "Ann", jobsDone: 50, revenueCents: 700000 },
        { techId: null, name: null, jobsDone: 1, revenueCents: 388000 },
      ],
      byPaymentMethod: [
        { method: "cash", jobsDone: 109, revenueCents: 1842000, collectedByTechsCents: 1454000 },
      ],
      byLeadSource: [{ leadSource: null, jobsDone: 109, revenueCents: 1842000 }],
      byWeekday: Array.from({ length: 7 }, (_, weekday) => ({
        weekday,
        jobsDone: 0,
        revenueCents: 0,
      })),
      byHour: Array.from({ length: 24 }, (_, hour) => ({ hour, jobsDone: 0, revenueCents: 0 })),
      highlights: [
        {
          kind: "top_job_type",
          jobTypeId: AC_SERVICE,
          name: "AC service call",
          profitCents: 421000,
          jobsDone: 54,
          shareBasisPoints: 3800,
        },
        {
          kind: "top_tech",
          techId: DANI,
          name: "Dani",
          revenueCents: 754000,
          jobsDone: 58,
          shareBasisPoints: 4100,
        },
        { kind: "best_month", month: "2026-11", revenueCents: 1842000 },
      ],
    });
    expect(db.calls[0]).toMatchObject({ userId: OLIVE, params: [BUSINESS, "2026-11"] });
    expect(db.calls[0]?.text).toContain("analytics.month_breakdowns($1, $2)");
  });

  it("given no month asked, when the breakdowns are read, then the database is asked for the business's current month (null) and its month comes back", async () => {
    const { get, db } = breakdownsSetup({ ...breakdownsAnswer, month: "2026-12" });

    const response = await get(`businessId=${BUSINESS}`);

    expect(response.status).toBe(200);
    expect(((await response.json()) as { month: string }).month).toBe("2026-12");
    expect(db.calls[0]).toMatchObject({ userId: OLIVE, params: [BUSINESS, null] });
  });

  it("given all six months are 0, when the breakdowns are read, then bestMonth is null and the lines are empty", async () => {
    const zeros = trend.map((one) => ({ ...one, revenue_cents: 0 }));
    const { get } = breakdownsSetup({
      ...breakdownsAnswer,
      revenue_by_month: zeros,
      best_month: null,
      profit_by_job_type: [],
      by_tech: [],
      highlights: [],
    });

    const response = await get(`businessId=${BUSINESS}&month=2026-11`);

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      bestMonth: null,
      profitByJobType: [],
      byTech: [],
      highlights: [],
    });
  });

  it("given a job type whose parts the business paid are more than its business share, when the month is read, then its profit below 0 is passed on", async () => {
    const { get } = breakdownsSetup({
      ...breakdownsAnswer,
      profit_by_job_type: [
        { job_type_id: REKEY, name: "Rekey", jobs_done: 1, profit_cents: -4000 },
      ],
      highlights: [],
    });

    const response = await get(`businessId=${BUSINESS}&month=2026-11`);

    expect(response.status).toBe(200);
    const body = (await response.json()) as { profitByJobType: { profitCents: number }[] };
    expect(body.profitByJobType[0]?.profitCents).toBe(-4000);
  });

  it("given a tech, when they ask a month, then scope is own, their one byTech line comes back, profitByJobType is null and highlights are empty", async () => {
    const { get, db } = breakdownsSetup(ownBreakdowns);

    const response = await get(`businessId=${BUSINESS}&month=2026-11`, "ann");

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      scope: "own",
      byTech: [{ techId: ANN, name: "Ann", jobsDone: 50, revenueCents: 700000 }],
      profitByJobType: null,
      highlights: [],
    });
    expect(db.calls[0]).toMatchObject({ userId: ANN, params: [BUSINESS, "2026-11"] });
  });

  it("given an owner (analytics.view_all), when they ask, then scope is business", async () => {
    const { get } = breakdownsSetup();

    const response = await get(`businessId=${BUSINESS}&month=2026-11`);

    expect(((await response.json()) as { scope: string }).scope).toBe("business");
  });

  it("given someone not in the business, when they ask, then the answer is 404 not_found and the database is not asked", async () => {
    const { get, db } = breakdownsSetup();

    const response = await get(`businessId=${OTHER_BUSINESS}&month=2026-11`);

    expect(response.status).toBe(404);
    const error = await errorOf(response);
    expect(error.code).toBe("not_found");
    expect(error.message).not.toBe("No such route");
    expect(db.calls).toHaveLength(0);
  });

  it("given someone removed after the token was issued (the database refuses, 42501), when they ask, then the answer is 404 not_found with no database words", async () => {
    const { get } = breakdownsSetup(breakdownsAnswer, true);

    const response = await get(`businessId=${BUSINESS}&month=2026-11`);

    expect(response.status).toBe(404);
    const text = await response.text();
    expect(JSON.parse(text).error.code).toBe("not_found");
    expect(JSON.parse(text).error.message).not.toBe("No such route");
    expect(text).not.toMatch(/reads its breakdowns/);
  });

  it.each([
    ["a month not in yyyy-mm", `businessId=${BUSINESS}&month=2026-13`],
    ["a month with a day", `businessId=${BUSINESS}&month=2026-11-01`],
    ["year 0000", `businessId=${BUSINESS}&month=0000-01`],
    ["a bad businessId", "businessId=nope&month=2026-11"],
  ])("given %s, when asked, then the answer is 400 validation_failed", async (_, query) => {
    const { get, db } = breakdownsSetup();

    const response = await get(query);

    expect(response.status).toBe(400);
    expect((await errorOf(response)).code).toBe("validation_failed");
    expect(db.calls).toHaveLength(0);
  });

  it("given a database answer with five trend months, when it is read, then the API does not pass it on", async () => {
    const { get } = breakdownsSetup({ ...breakdownsAnswer, revenue_by_month: trend.slice(1) });

    const response = await get(`businessId=${BUSINESS}&month=2026-11`);

    expect(response.status).toBe(500);
  });

  it("given one job type made $500 and another lost $200, when the owner reads the month, then the answer is 200 with profit lines and no top_job_type highlight", async () => {
    const { get } = breakdownsSetup({
      ...breakdownsAnswer,
      profit_by_job_type: [
        { job_type_id: REKEY, name: "Rekey", jobs_done: 1, profit_cents: 50000 },
        { job_type_id: CAR_LOCKOUT, name: "Car lockout", jobs_done: 1, profit_cents: -20000 },
      ],
      // The database skips top_job_type: its share would be 16667 basis points.
      highlights: breakdownsAnswer.highlights.slice(1),
    });

    const response = await get(`businessId=${BUSINESS}&month=2026-11`);

    expect(response.status).toBe(200);
    const body = (await response.json()) as { highlights: { kind: string }[] };
    expect(body.highlights.map((one) => one.kind)).toEqual(["top_tech", "best_month"]);
  });

  it("given a database answer with a highlight share above 10000 basis points, when it is read, then the API does not pass it on", async () => {
    const [topJobType, ...rest] = breakdownsAnswer.highlights;
    const { get } = breakdownsSetup({
      ...breakdownsAnswer,
      highlights: [{ ...topJobType, share_basis_points: 16667 }, ...rest],
    });

    const response = await get(`businessId=${BUSINESS}&month=2026-11`);

    expect(response.status).toBe(500);
  });

  it("given a database answer with a highlight kind the contract does not know, when it is read, then the API does not pass it on", async () => {
    const { get } = breakdownsSetup({
      ...breakdownsAnswer,
      highlights: [{ kind: "slow_offers", month: "2026-11", revenue_cents: 0 }],
    });

    const response = await get(`businessId=${BUSINESS}&month=2026-11`);

    expect(response.status).toBe(500);
  });
});

// B192 acceptance, API side: the same route answers payment method, lead source, weekday and hour
// lists and the top_payment_method highlight. The numbers, order and rules are decided by
// analytics.month_breakdowns (supabase/tests/more_breakdowns.sql); the API checks the shape.
// Spec: agent-os/specs/2026-12-15-1200-more-breakdowns
const slots = (key: "weekday" | "hour", length: number, filled: Record<number, [number, number]>) =>
  Array.from({ length }, (_, at) => ({
    [key]: at,
    jobs_done: filled[at]?.[0] ?? 0,
    revenue_cents: filled[at]?.[1] ?? 0,
  }));

const topPaymentMethod = {
  kind: "top_payment_method",
  method: "cash",
  revenue_cents: 50000,
  collected_by_techs_cents: 30000,
  jobs_done: 2,
  share_basis_points: 4762,
};

const moreAnswer = {
  ...breakdownsAnswer,
  by_payment_method: [
    { method: "cash", jobs_done: 2, revenue_cents: 50000, collected_by_techs_cents: 30000 },
    { method: "card", jobs_done: 2, revenue_cents: 35000, collected_by_techs_cents: 10000 },
    { method: "check", jobs_done: 1, revenue_cents: 10000, collected_by_techs_cents: 0 },
    { method: "zelle", jobs_done: 1, revenue_cents: 10000, collected_by_techs_cents: 0 },
  ],
  by_lead_source: [
    { lead_source: "google", jobs_done: 1, revenue_cents: 30000 },
    { lead_source: "referral", jobs_done: 1, revenue_cents: 25000 },
    { lead_source: "yelp", jobs_done: 1, revenue_cents: 20000 },
    { lead_source: "repeat", jobs_done: 1, revenue_cents: 10000 },
    { lead_source: "other", jobs_done: 1, revenue_cents: 10000 },
    { lead_source: null, jobs_done: 1, revenue_cents: 10000 },
  ],
  by_weekday: slots("weekday", WEEKDAYS, {
    2: [1, 25000],
    3: [2, 20000],
    4: [1, 10000],
    5: [1, 20000],
    6: [1, 30000],
  }),
  by_hour: slots("hour", DAY_HOURS, {
    9: [2, 20000],
    10: [1, 25000],
    14: [1, 10000],
    19: [1, 30000],
    23: [1, 20000],
  }),
  highlights: [breakdownsAnswer.highlights[0], topPaymentMethod, breakdownsAnswer.highlights[1]],
};

describe("GET /v1/insights/breakdowns, more breakdowns (B192)", () => {
  it("given done jobs paid by cash, card and Zelle in November 2026, when the owner asks 2026-11, then byPaymentMethod has one line per method with its jobs done and revenue, most revenue first", async () => {
    const { get } = breakdownsSetup(moreAnswer);

    const response = await get(`businessId=${BUSINESS}&month=2026-11`);

    expect(response.status).toBe(200);
    expect(((await response.json()) as { byPaymentMethod: unknown }).byPaymentMethod).toEqual([
      { method: "cash", jobsDone: 2, revenueCents: 50000, collectedByTechsCents: 30000 },
      { method: "card", jobsDone: 2, revenueCents: 35000, collectedByTechsCents: 10000 },
      { method: "check", jobsDone: 1, revenueCents: 10000, collectedByTechsCents: 0 },
      { method: "zelle", jobsDone: 1, revenueCents: 10000, collectedByTechsCents: 0 },
    ]);
  });

  it("given done jobs from Google, Yelp and referral and some with no lead source, when the owner reads the month, then byLeadSource carries one line per source and the leadSource null line last", async () => {
    const { get } = breakdownsSetup(moreAnswer);

    const response = await get(`businessId=${BUSINESS}&month=2026-11`);

    const body = (await response.json()) as { byLeadSource: { leadSource: string | null }[] };
    expect(body.byLeadSource.map((line) => line.leadSource)).toEqual([
      "google",
      "referral",
      "yelp",
      "repeat",
      "other",
      null,
    ]);
    expect(body.byLeadSource[5]).toEqual({ leadSource: null, jobsDone: 1, revenueCents: 10000 });
  });

  it("given any month, when the breakdowns are read, then byWeekday has 7 items, weekday 0 (Sunday) to 6, and byHour 24 items, hour 0 to 23, with 0 jobs and 0 revenue where none", async () => {
    const { get } = breakdownsSetup(moreAnswer);

    const response = await get(`businessId=${BUSINESS}&month=2026-11`);

    const body = (await response.json()) as {
      byWeekday: { weekday: number; jobsDone: number; revenueCents: number }[];
      byHour: { hour: number; jobsDone: number; revenueCents: number }[];
    };
    expect(body.byWeekday.map((item) => item.weekday)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(body.byHour.map((item) => item.hour)).toEqual(
      Array.from({ length: 24 }, (_, hour) => hour),
    );
    expect(body.byWeekday[0]).toEqual({ weekday: 0, jobsDone: 0, revenueCents: 0 });
    expect(body.byWeekday[6]).toEqual({ weekday: 6, jobsDone: 1, revenueCents: 30000 });
    expect(body.byHour[19]).toEqual({ hour: 19, jobsDone: 1, revenueCents: 30000 });
  });

  it.each([
    ["six weekdays", { by_weekday: slots("weekday", 6, {}) }],
    ["23 hours", { by_hour: slots("hour", 23, {}) }],
    ["no byLeadSource", { by_lead_source: undefined }],
    [
      "a payment method the contract does not know",
      {
        by_payment_method: [
          { method: "bitcoin", jobs_done: 1, revenue_cents: 1, collected_by_techs_cents: 0 },
        ],
      },
    ],
  ])(
    "given a database answer with %s, when it is read, then the API does not pass it on",
    async (_, broken) => {
      const { get } = breakdownsSetup({ ...moreAnswer, ...broken });

      const response = await get(`businessId=${BUSINESS}&month=2026-11`);

      expect(response.status).toBe(500);
    },
  );

  it("given cash is 61% of the month's revenue from 80 jobs, $11,240 of it paid to techs, and 2 or more methods have revenue, when the owner reads the month, then a top_payment_method highlight has method cash, its revenue, collectedByTechsCents 1124000, 80 jobs and 6100 basis points", async () => {
    const { get } = breakdownsSetup({
      ...moreAnswer,
      highlights: [
        {
          kind: "top_payment_method",
          method: "cash",
          revenue_cents: 1830000,
          collected_by_techs_cents: 1124000,
          jobs_done: 80,
          share_basis_points: 6100,
        },
      ],
    });

    const response = await get(`businessId=${BUSINESS}&month=2026-11`);

    expect(response.status).toBe(200);
    expect(((await response.json()) as { highlights: unknown }).highlights).toEqual([
      {
        kind: "top_payment_method",
        method: "cash",
        revenueCents: 1830000,
        collectedByTechsCents: 1124000,
        jobsDone: 80,
        shareBasisPoints: 6100,
      },
    ]);
  });

  it("given all four rules apply, when the month is read, then the highlights are top_job_type, top_payment_method, top_tech, and best_month is left out (at most 3)", async () => {
    const { get } = breakdownsSetup(moreAnswer);

    const response = await get(`businessId=${BUSINESS}&month=2026-11`);

    const body = (await response.json()) as { highlights: { kind: string }[] };
    expect(body.highlights.map((one) => one.kind)).toEqual([
      "top_job_type",
      "top_payment_method",
      "top_tech",
    ]);
  });

  it("given a tech and another tech's jobs, when the first asks a month, then the payment method, lead source, weekday and hour lists the database scoped to them are passed on and highlights are empty", async () => {
    const own = {
      ...moreAnswer,
      scope: "own",
      profit_by_job_type: null,
      by_tech: [{ tech_id: ANN, name: "Ann", jobs_done: 3, revenue_cents: 65000 }],
      by_payment_method: [
        { method: "cash", jobs_done: 1, revenue_cents: 30000, collected_by_techs_cents: 30000 },
      ],
      by_lead_source: [{ lead_source: "google", jobs_done: 1, revenue_cents: 30000 }],
      by_weekday: slots("weekday", WEEKDAYS, { 6: [1, 30000] }),
      by_hour: slots("hour", DAY_HOURS, { 19: [1, 30000] }),
      highlights: [],
    };
    const { get, db } = breakdownsSetup(own);

    const response = await get(`businessId=${BUSINESS}&month=2026-11`, "ann");

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      scope: "own",
      byPaymentMethod: [
        { method: "cash", jobsDone: 1, revenueCents: 30000, collectedByTechsCents: 30000 },
      ],
      byLeadSource: [{ leadSource: "google", jobsDone: 1, revenueCents: 30000 }],
      highlights: [],
    });
    expect(db.calls[0]).toMatchObject({ userId: ANN, params: [BUSINESS, "2026-11"] });
  });

  it("given someone not in the business, when they ask, then the answer is still 404 not_found (B191 errors unchanged)", async () => {
    const { get, db } = breakdownsSetup(moreAnswer);

    const response = await get(`businessId=${OTHER_BUSINESS}&month=2026-11`);

    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
    expect(db.calls).toHaveLength(0);
  });

  it("given the contract, when its weekday and hour sizes are read, then WEEKDAYS is 7 and DAY_HOURS is 24", () => {
    const sizes = [WEEKDAYS, DAY_HOURS];

    expect(sizes).toEqual([7, 24]);
  });
});

// B242 acceptance, API side: GET /v1/insights/areas through the app, with a fake database.
// The lines, their order and the scope are decided by analytics.month_by_area
// (supabase/tests/month_by_area.sql); the API checks the answer's shape and passes it on.
// Spec: agent-os/specs/2026-12-19-0105-month-by-area
const areasAnswer = {
  time_zone: "America/Chicago",
  month: "2026-11",
  scope: "business",
  by_area: [
    { area: "Austin", jobs_done: 2, revenue_cents: 55000 },
    { area: "Round Rock", jobs_done: 2, revenue_cents: 29000 },
    { area: "78701", jobs_done: 1, revenue_cents: 10000 },
    { area: null, jobs_done: 2, revenue_cents: 20000 },
  ],
};

function areasSetup(answer: unknown = areasAnswer, refuse = false) {
  const db = createFakeDb(() => {
    if (refuse) throw dbRefused("only a member of the business reads its areas");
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
  const get = (query: string, token = "olive") =>
    app.request(`/v1/insights/areas?${query}`, { headers: { authorization: `Bearer ${token}` } });
  return { get, db };
}

describe("GET /v1/insights/areas", () => {
  it("given done jobs in November 2026 picked in Austin, Round Rock and Austin, when the owner asks 2026-11, then byArea has one line per city with its jobs done and revenue, most revenue first", async () => {
    const { get, db } = areasSetup();

    const response = await get(`businessId=${BUSINESS}&month=2026-11`);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      timeZone: "America/Chicago",
      month: "2026-11",
      scope: "business",
      byArea: [
        { area: "Austin", jobsDone: 2, revenueCents: 55000 },
        { area: "Round Rock", jobsDone: 2, revenueCents: 29000 },
        { area: "78701", jobsDone: 1, revenueCents: 10000 },
        { area: null, jobsDone: 2, revenueCents: 20000 },
      ],
    });
    expect(db.calls[0]).toMatchObject({ userId: OLIVE, params: [BUSINESS, "2026-11"] });
    expect(db.calls[0]?.text).toContain("analytics.month_by_area($1, $2)");
  });

  it("given an area with no done job that month, when the month is read, then it has no line; a month with no done jobs answers byArea empty", async () => {
    const { get } = areasSetup({ ...areasAnswer, month: "2025-05", by_area: [] });

    const response = await get(`businessId=${BUSINESS}&month=2025-05`);

    expect(response.status).toBe(200);
    expect(((await response.json()) as { byArea: unknown }).byArea).toEqual([]);
  });

  it("given no month, when the owner asks, then the answer is the business's current month with its timeZone", async () => {
    const { get, db } = areasSetup({ ...areasAnswer, month: "2026-12" });

    const response = await get(`businessId=${BUSINESS}`);

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ month: "2026-12", timeZone: "America/Chicago" });
    expect(db.calls[0]).toMatchObject({ userId: OLIVE, params: [BUSINESS, null] });
  });

  it("given done jobs with a street address and a saved point, when the month is read, then the answer holds only timeZone, month, scope and byArea lines of area, jobsDone, revenueCents (no street, point, customer or phone)", async () => {
    const leaky = {
      ...areasAnswer,
      address: "1 Main St",
      by_area: [
        {
          area: "Austin",
          jobs_done: 2,
          revenue_cents: 55000,
          lat: 30.2672,
          lng: -97.7431,
          customer_name: "Carla",
          phone: "+15551242001",
        },
      ],
    };
    const { get } = areasSetup(leaky);

    const response = await get(`businessId=${BUSINESS}&month=2026-11`);

    expect(response.status).toBe(200);
    const body = (await response.json()) as { byArea: Record<string, unknown>[] };
    expect(Object.keys(body).sort()).toEqual(["byArea", "month", "scope", "timeZone"]);
    expect(Object.keys(body.byArea[0] ?? {}).sort()).toEqual(["area", "jobsDone", "revenueCents"]);
  });

  it("given the owner, when they ask a month, then scope is business and every tech's jobs count", async () => {
    const { get } = areasSetup();

    const response = await get(`businessId=${BUSINESS}&month=2026-11`);

    expect(await response.json()).toMatchObject({ scope: "business" });
  });

  it("given a tech and another tech's jobs in another city, when the first asks a month, then scope is own and only the caller's jobs count (no line for the other city)", async () => {
    const own = {
      ...areasAnswer,
      scope: "own",
      by_area: [
        { area: "Austin", jobs_done: 2, revenue_cents: 55000 },
        { area: null, jobs_done: 1, revenue_cents: 12000 },
      ],
    };
    const { get, db } = areasSetup(own);

    const response = await get(`businessId=${BUSINESS}&month=2026-11`, "ann");

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      scope: "own",
      byArea: [
        { area: "Austin", jobsDone: 2, revenueCents: 55000 },
        { area: null, jobsDone: 1, revenueCents: 12000 },
      ],
    });
    expect(db.calls[0]).toMatchObject({ userId: ANN, params: [BUSINESS, "2026-11"] });
  });

  it("given two businesses, when the owner of one asks, then no job of the other counts (the database is asked for the caller's business only)", async () => {
    const { get, db } = areasSetup();

    await get(`businessId=${BUSINESS}&month=2026-11`);

    expect(db.calls).toHaveLength(1);
    expect(db.calls[0]?.params[0]).toBe(BUSINESS);
  });

  it("given someone not in the business, when they ask, then the answer is 404 not_found", async () => {
    const { get, db } = areasSetup();

    const response = await get(`businessId=${OTHER_BUSINESS}&month=2026-11`);

    expect(response.status).toBe(404);
    const error = await errorOf(response);
    expect(error.code).toBe("not_found");
    expect(error.message).not.toBe("No such route");
    expect(db.calls).toHaveLength(0);
  });

  it("given someone removed since the token was issued (the database refuses, 42501), when they ask, then the answer is 404 not_found with no database words", async () => {
    const { get } = areasSetup(areasAnswer, true);

    const response = await get(`businessId=${BUSINESS}&month=2026-11`);

    expect(response.status).toBe(404);
    const text = await response.text();
    expect(JSON.parse(text).error.code).toBe("not_found");
    expect(JSON.parse(text).error.message).not.toBe("No such route");
    expect(text).not.toMatch(/reads its areas/);
  });

  it.each([
    ["a businessId that is not a uuid", "businessId=nope&month=2026-11"],
    ["a month 2026-13", `businessId=${BUSINESS}&month=2026-13`],
  ])("given %s, when someone asks, then the answer is 400 validation_failed", async (_, query) => {
    const { get, db } = areasSetup();

    const response = await get(query);

    expect(response.status).toBe(400);
    const error = await errorOf(response);
    expect(error.code).toBe("validation_failed");
    expect(error.message).not.toBe("No such route");
    expect(db.calls).toHaveLength(0);
  });

  it.each([
    ["a line with 0 jobs", { by_area: [{ area: "Austin", jobs_done: 0, revenue_cents: 0 }] }],
    ["no by_area", { by_area: undefined }],
    ["a scope the contract does not know", { scope: "team" }],
  ])(
    "given a database answer with %s, when it is read, then the API does not pass it on",
    async (_, broken) => {
      const { get } = areasSetup({ ...areasAnswer, ...broken });

      const response = await get(`businessId=${BUSINESS}&month=2026-11`);

      expect(response.status).toBe(500);
    },
  );
});
