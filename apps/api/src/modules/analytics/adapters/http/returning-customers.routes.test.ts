// B464 acceptance, API side, with a fake database that answers raw sums
// (supabase/tests/returning_customers.sql decides them).
// Spec: agent-os/specs/2026-12-23-0007-returning-customers-api
import type { ApiError, CallAgain, ReturningCustomers } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "../../../../app";
import { createFakeDb, dbRefused } from "../../../../platform/db";
import type { Caller } from "../../../../platform/http";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const CARLA = "0193b6a0-7c00-7000-8000-0000000000f1";

const callers: Record<string, Caller> = {
  olive: { userId: OLIVE, businesses: { [BUSINESS]: ["analytics.view_all", "customer.view"] } },
  noCustomers: { userId: OLIVE, businesses: { [BUSINESS]: ["analytics.view_all"] } },
  noAnalytics: { userId: ANN, businesses: { [BUSINESS]: ["customer.view"] } },
};

const day = (n: number, cameBack: boolean, jobs: number, charged: number, kept: number) => ({
  day: n,
  came_back: cameBack,
  jobs_done: jobs,
  charged_cents: charged,
  kept_cents: kept,
});
const booked = (n: number, price: number | null) => ({
  day: n,
  quoted_price_cents: price,
  tax_basis_points: null,
  job_percent: null,
  job_type_percent: null,
  tech_percent: 35,
});

const december = {
  outcome: "ok",
  time_zone: "America/New_York",
  month: "2026-12",
  is_running: true,
  through_day: 22,
  business_percent: 40,
  jobs_ever: 500,
  days: [day(5, true, 2, 30000, 18000), day(6, false, 3, 45000, 20000)],
  before_days: [day(10, true, 1, 10000, 6000), day(25, true, 1, 12000, 7000)],
  months: ["2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"].map((month) => ({
    month,
    came_back: month === "2026-12" ? 2 : 0,
    new: month === "2026-12" ? 3 : 0,
  })),
  booked: [booked(28, 20000), booked(29, null)],
  job_types: [] as unknown[],
  techs: [] as unknown[],
  call_again: 2,
  best_customers: [
    {
      customer_id: CARLA,
      name: null,
      jobs_done: 9,
      charged_cents: 90000,
      last_job_at: "2026-12-05T15:00:00+00:00",
    },
  ] as unknown[] | null,
};

const callAgain = {
  outcome: "ok",
  time_zone: "America/New_York",
  total: 2,
  customers: [
    {
      customer_id: CARLA,
      name: "Carla",
      phone: "+15554640001",
      jobs_done: 2,
      last_job_at: "2026-08-05T15:00:00+00:00",
      email: "carla@example.com",
      address: "1 Main St",
    },
  ],
};

function setup(answer: unknown = december, refuse = false, calls: unknown = callAgain) {
  const db = createFakeDb((sql: string) => {
    if (refuse) throw dbRefused("not allowed");
    return [{ answer: sql.includes("call_again(") ? calls : answer }];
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
  const ask = (path: string, token: string) =>
    app.request(`/v1/insights/${path}`, { headers: { authorization: `Bearer ${token}` } });
  return {
    page: (query = `businessId=${BUSINESS}`, token = "olive") =>
      ask(`returning-customers?${query}`, token),
    list: (query = `businessId=${BUSINESS}`, token = "olive") => ask(`call-again?${query}`, token),
    ask,
  };
}

async function read(answer: unknown = december, token = "olive") {
  const response = await setup(answer).page(undefined, token);
  expect(response.status, await response.clone().text()).toBe(200);
  return (await response.json()) as ReturningCustomers;
}

const codeOf = async (response: Response) => [
  response.status,
  ((await response.json()) as ApiError).error.code,
];

describe("GET /v1/insights/returning-customers: money", () => {
  it("given December 22, when the owner reads December, then `before` is November 1 to 22", async () => {
    const body = await read();

    expect(body.before).toMatchObject({
      month: "2026-11",
      throughDay: 22,
      cameBack: { jobsDone: 1, chargedCents: 10000, keptCents: 6000 },
    });
    expect(body.keptByDay.month.at(-1)).toEqual({ day: 22, keptCents: 18000 });
  });

  it("given a month before with no finished job, then `before` is null and its days are empty", async () => {
    const body = await read({ ...december, before_days: [] });

    expect(body.before).toBeNull();
    expect(body.keptByDay.before).toEqual([]);
  });

  it("given no job from past customers, then their average is null and the money is 0", async () => {
    const body = await read({ ...december, days: [day(6, false, 3, 45000, 20000)] });

    expect(body.numbers.cameBack).toEqual({
      jobsDone: 0,
      chargedCents: 0,
      keptCents: 0,
      keptUnknownJobs: 0,
      averageCents: null,
    });
  });

  it("given booked jobs of past customers with and without a quoted price, then expected adds only those with one and counts both", async () => {
    const body = await read();

    expect(body.expected).toEqual({ keptCents: 31000, jobsAdded: 1, jobsWithoutPrice: 1 });
  });

  it("given a finished month, then expected is null and the booked line is empty", async () => {
    const body = await read({ ...december, is_running: false, through_day: 31, booked: [] });

    expect(body.expected).toBeNull();
    expect(body.keptByDay.booked).toEqual([]);
  });

  it("given December, then the rate counts first jobs of July, August and September", async () => {
    const { comeBackRate } = await read();

    expect(comeBackRate).toMatchObject({ fromMonth: "2026-07", toMonth: "2026-09" });
  });

  it("given first jobs closed with no tech, then that row is last and never named", async () => {
    const rekey = { job_type_id: BUSINESS, name: "Rekey", first_jobs: 15, came_back: 10 };
    const techs = [
      { tech_id: null, name: null, first_jobs: 10, came_back: 9 },
      { tech_id: ANN, name: "Ann", first_jobs: 5, came_back: 1 },
    ];

    const { comeBackRate } = await read({ ...december, job_types: [rekey], techs });

    expect(comeBackRate.techs).toEqual({
      title: { kind: "one_tech", techId: ANN },
      rows: [
        { techId: ANN, name: "Ann", firstJobs: 5, cameBack: 1, rateBasisPoints: 2000 },
        { techId: null, name: null, firstJobs: 10, cameBack: 9, rateBasisPoints: 9000 },
      ],
    });
    expect(comeBackRate).toMatchObject({
      firstJobs: 15,
      cameBack: 10,
      rateBasisPoints: 6667,
      jobTypes: { title: { kind: "comes_back_most", jobTypeId: BUSINESS, rateBasisPoints: 6667 } },
    });
  });

  it("given the top customer has 2 jobs, then the title says `not_enough_jobs`", async () => {
    const top = { ...(december.best_customers?.[0] as object), jobs_done: 2 };

    const { bestCustomers } = await read({ ...december, best_customers: [top] });

    expect(bestCustomers?.title).toEqual({ kind: "not_enough_jobs" });
  });

  it("given a past month is asked, then `callAgain` is still today's count and equals the list's `total`", async () => {
    const page = await read({ ...december, month: "2026-10", is_running: false, booked: [] });
    const list = (await (await setup().list()).json()) as CallAgain;

    expect([page.callAgain, list.total]).toEqual([2, 2]);
  });
});

describe("GET /v1/insights: customers, permissions and privacy", () => {
  it("given a person without `customer.view`, then the call again list answers `permission_denied`", async () => {
    const response = await setup().list(undefined, "noCustomers");

    expect(await codeOf(response)).toEqual([403, "permission_denied"]);
  });

  it("given a person with `customer.view` but without `analytics.view_all`, then both routes answer `permission_denied`", async () => {
    const api = setup();

    const answers = [
      await codeOf(await api.page(undefined, "noAnalytics")),
      await codeOf(await api.list(undefined, "noAnalytics")),
    ];

    expect(answers).toEqual([
      [403, "permission_denied"],
      [403, "permission_denied"],
    ]);
  });

  it("given a person without `customer.view`, then `getReturningCustomers` answers 200 with `bestCustomers` null and no customer id or name in it", async () => {
    const body = await read({ ...december, best_customers: null }, "noCustomers");

    expect(body.bestCustomers).toBeNull();
    expect(JSON.stringify(body)).not.toContain(CARLA);
  });

  it("given a person who lost either action after the token was issued, then the database decides: 403, or `bestCustomers` null", async () => {
    const refused = await setup(december, true).page();
    const body = await read({ ...december, best_customers: null });

    expect(await codeOf(refused)).toEqual([403, "permission_denied"]);
    expect(body.bestCustomers).toBeNull();
  });

  it("given a person who is not in the business, or was removed after the token, then both answer 404 `not_found`", async () => {
    const gone = { outcome: "not_found" };
    const api = setup(gone, false, gone);

    for (const response of [await api.page(), await api.list()]) {
      const { error } = (await response.json()) as ApiError;
      expect([response.status, error.code, error.message]).toEqual([404, "not_found", "Not found"]);
    }
  });

  it("given `getReturningCustomers`, then it has no phone, email or address; the call again list has the phone and no email or address", async () => {
    const page = JSON.stringify(await read());
    const list = await (await setup().list()).text();

    expect(page).not.toMatch(/phone|email|address|\+1555/i);
    expect(list).toContain("+15554640001");
    expect(list).not.toMatch(/email|address|Main St/i);
  });

  it("given a customer saved without a name, then the row has a null name", async () => {
    const { bestCustomers } = await read();

    expect(bestCustomers?.rows[0]?.name).toBeNull();
  });
});

describe("GET /v1/insights: input and first jobs", () => {
  it("given a wrong businessId or month, or a month after the current one, then the answer is 400 `validation_failed`", async () => {
    const answers = [
      await setup().page("businessId=nope"),
      await setup().page(`businessId=${BUSINESS}&month=2026-13`),
      await setup({ outcome: "future_month" }).page(`businessId=${BUSINESS}&month=2099-01`),
      await setup().list("businessId=nope"),
    ];

    expect(await Promise.all(answers.map(codeOf))).toEqual(
      Array(4).fill([400, "validation_failed"]),
    );
  });

  it("given month `0001-03`, then `getReturningCustomers`, `getOwnerInsights` and the other month routes answer 400 `validation_failed`, not 500", async () => {
    const paths = ["returning-customers", "owner", "month", "breakdowns", "areas"];

    const answers = await Promise.all(
      paths.map(async (path) =>
        codeOf(await setup().ask(`${path}?businessId=${BUSINESS}&month=0001-03`, "olive")),
      ),
    );

    expect(answers).toEqual(Array(paths.length).fill([400, "validation_failed"]));
  });

  it("given month `0002-01`, then `getReturningCustomers` and `getOwnerInsights` answer 200", async () => {
    const api = setup({ ...december, month: "0002-01", is_running: false, booked: [] });

    const response = await api.page(`businessId=${BUSINESS}&month=0002-01`);

    // getOwnerInsights with its own sums: owner-insights.routes.test.ts.
    expect(response.status, await response.clone().text()).toBe(200);
  });

  it("given fewer than 10 jobs done ever, then `hasCharts` is false; with 10, true", async () => {
    const charts = [
      (await read({ ...december, jobs_ever: 9 })).hasCharts,
      (await read({ ...december, jobs_ever: 10 })).hasCharts,
    ];

    expect(charts).toEqual([false, true]);
  });

  it("given no job ever, then every list is empty and every title says `no_jobs`", async () => {
    const body = await read({
      ...december,
      jobs_ever: 0,
      days: [],
      before_days: [],
      booked: [],
      call_again: 0,
      best_customers: [],
    });

    expect([
      body.newAndReturning.title,
      body.comeBackRate.jobTypes.title,
      body.comeBackRate.techs.title,
      body.bestCustomers?.title,
    ]).toEqual(Array(4).fill({ kind: "no_jobs" }));
    expect([
      body.comeBackRate.jobTypes.rows,
      body.comeBackRate.techs.rows,
      body.bestCustomers?.rows,
    ]).toEqual([[], [], []]);
  });
});

// Spec: agent-os/specs/2026-12-26-0900-tax-on-top/b721.md (B721).
describe("GET /v1/insights/returning-customers: expected with tax", () => {
  it("R20. Given a business that splits the tax and a past customer's booked $100 job at 8%, tech 40%, then the forecast adds $56.80; R21. one that keeps the tax adds $60", async () => {
    const row = { ...booked(28, 10000), tech_percent: 40, tax_basis_points: 800 };
    const addedBy = async (techSharesTax: boolean) => {
      const { expected, keptByDay } = await read({
        ...december,
        booked: [{ ...row, tech_shares_tax: techSharesTax }],
      });
      return (expected?.keptCents ?? 0) - (keptByDay.month.at(-1)?.keptCents ?? 0);
    };

    const added = [await addedBy(true), await addedBy(false)];

    expect(added).toEqual([5680, 6000]);
  });
});
