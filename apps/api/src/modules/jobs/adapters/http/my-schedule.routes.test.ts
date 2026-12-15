// Spec: agent-os/specs/2026-12-15-0025-my-schedule
// Day, own-job and permission rules live in jobs.my_schedule (supabase/tests/my_schedule.sql).
// These tests check the route: open to any signed-in person, fields checked, answer shape.
import type { ApiError, MySchedule } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "../../../../app";
import { createFakeDb, dbRefused } from "../../../../platform/db";
import type { Caller } from "../../../../platform/http";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";

const MIKE = "0193b6a0-7c00-7000-8000-0000000000a1";
const KEY_PRO = "0193b6a0-7c00-7000-8000-00000000000a";
const BOB_LOCKS = "0193b6a0-7c00-7000-8000-00000000000b";
const JOB_1 = "0193b6a0-7c00-7000-8000-0000000000c1";
const JOB_2 = "0193b6a0-7c00-7000-8000-0000000000c2";

// Postgres writes timestamptz in jsonb with an offset and microseconds.
const row = (parts: Record<string, unknown> = {}) => ({
  id: JOB_1,
  business_id: KEY_PRO,
  status: "accepted",
  urgent: false,
  job_type: { name: "Car lockout", icon: "car" },
  address: "1 Main St",
  start: "2026-12-15T19:00:00.000000+00:00",
  scheduled_at: "2026-12-15T19:00:00.000000+00:00",
  minutes: 30,
  day: "2026-12-15",
  ...parts,
});

const answer = {
  businesses: [
    { id: BOB_LOCKS, name: "Bob Locks", time_zone: "America/Chicago", today: "2026-12-15" },
    { id: KEY_PRO, name: "Key Pro", time_zone: "America/New_York", today: "2026-12-15" },
  ],
  jobs: [
    { ...row({ customer_phone: "+15551112222", amount_cents: 18000, customer_name: "Carla" }) },
    row({
      id: JOB_2,
      status: "on_the_way",
      start: "2026-12-15T20:00:00+00:00",
      scheduled_at: null,
      day: "2026-12-15",
    }),
  ],
};

function setup(options: { refuse?: boolean; token?: string } = {}) {
  const db = createFakeDb(() => {
    if (options.refuse) throw dbRefused("only jovi_api reads the schedule");
    return [{ answer }];
  });
  const callers: Record<string, Caller> = {
    mike: { userId: MIKE, businesses: {} },
    both: { userId: MIKE, businesses: { [KEY_PRO]: ["job.update_status"], [BOB_LOCKS]: [] } },
  };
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
  const get = (query: string, token = "mike") =>
    app.request(`/v1/my-schedule${query}`, { headers: { authorization: `Bearer ${token}` } });
  return { get, db };
}

const errorOf = async (response: Response) => ((await response.json()) as ApiError).error;

describe("GET /v1/my-schedule", () => {
  it("given a job I took scheduled today at 14:00 business time, when I ask my schedule, then it shows with start, job type, address, length, business id and day", async () => {
    const { get, db } = setup();

    const response = await get("?from=2026-12-15&days=3");

    expect(response.status).toBe(200);
    const body = (await response.json()) as MySchedule;
    expect(body.jobs[0]).toEqual({
      id: JOB_1,
      businessId: KEY_PRO,
      status: "accepted",
      urgent: false,
      jobType: { name: "Car lockout", icon: "car" },
      address: "1 Main St",
      start: "2026-12-15T19:00:00.000Z",
      scheduledAt: "2026-12-15T19:00:00.000Z",
      minutes: 30,
      day: "2026-12-15",
    });
    expect(db.calls[0]).toMatchObject({ userId: MIKE, params: ["2026-12-15", 3] });
    expect(db.calls[0]?.text).toContain("jobs.my_schedule($1, $2)");
  });

  it('given a "now" job I took, when I ask my schedule, then scheduledAt is null and start is kept', async () => {
    const { get } = setup();

    const body = (await (await get("")).json()) as MySchedule;

    expect(body.jobs[1]).toMatchObject({
      id: JOB_2,
      status: "on_the_way",
      scheduledAt: null,
      start: "2026-12-15T20:00:00.000Z",
    });
  });

  it("given no `from`, when I ask my schedule, then the database is asked for each business's today (null) and 7 days", async () => {
    const { get, db } = setup();

    await get("");

    expect(db.calls[0]?.params).toEqual([null, 7]);
  });

  it("given I work jobs in two businesses, when I ask my schedule, then both businesses are listed with name, time zone and today, and jobs of both show", async () => {
    const { get } = setup();

    const body = (await (await get("")).json()) as MySchedule;

    expect(body.businesses).toEqual([
      { id: BOB_LOCKS, name: "Bob Locks", timeZone: "America/Chicago", today: "2026-12-15" },
      { id: KEY_PRO, name: "Key Pro", timeZone: "America/New_York", today: "2026-12-15" },
    ]);
    expect(body.jobs).toHaveLength(2);
  });

  it("given a schedule answer with a phone, customer or money, when I ask my schedule, then none is sent", async () => {
    const { get } = setup();

    const text = await (await get("")).text();

    expect(text).not.toMatch(/customer|phone|amount/i);
  });

  it.each([
    ["days 0", "?days=0"],
    ["days 8", "?days=8"],
    ["a wrong from", "?from=2026-13-40"],
    ["a from that is not yyyy-mm-dd", "?from=12%2F15%2F2026"],
  ])(
    "given `days` 0 or 8, or a wrong `from` (%s), when I ask my schedule, then the answer is 400 `validation_failed`",
    async (_, query) => {
      const { get, db } = setup();

      const response = await get(query);

      expect(response.status).toBe(400);
      expect((await errorOf(response)).code).toBe("validation_failed");
      expect(db.calls).toHaveLength(0);
    },
  );

  it("given someone who works jobs nowhere (no business in the token), when they ask, then it answers 200 from the database, which keeps only their businesses", async () => {
    const { get, db } = setup();

    const response = await get("", "mike");

    expect(response.status).toBe(200);
    expect(db.calls).toHaveLength(1);
  });

  it("given the database refuses (42501), when I ask my schedule, then the answer is 403 with no database words", async () => {
    const { get } = setup({ refuse: true });

    const response = await get("");

    expect(response.status).toBe(403);
    const text = await response.text();
    expect(JSON.parse(text).error.code).toBe("permission_denied");
    expect(text).not.toMatch(/jovi_api/);
  });

  it("given no token, when I ask my schedule, then the answer is 401", async () => {
    const { db } = setup();
    const app = createApp({
      logger: createLogger("fatal"),
      errorReporter: createFakeErrorReporter(),
      verifyToken: async () => {
        throw new Error("unused");
      },
      db,
    });

    const response = await app.request("/v1/my-schedule");

    expect(response.status).toBe(401);
  });
});
