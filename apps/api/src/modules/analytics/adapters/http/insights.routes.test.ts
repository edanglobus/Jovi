// B26 acceptance, API side: GET /v1/insights/month through the app, with a fake database.
// The numbers themselves are decided by analytics.month_numbers (supabase/tests/month_numbers.sql).
// Spec: agent-os/specs/2026-12-14-2035-monthly-insights
import type { ApiError } from "@jovi/shared";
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
});
