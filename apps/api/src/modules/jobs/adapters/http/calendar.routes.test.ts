// Spec: agent-os/specs/2026-12-14-2030-calendar and agent-os/specs/2026-12-18-2200-calendar-block-price
// The day and overlap rules live in jobs.calendar (supabase/tests/calendar.sql). These tests check
// the route: who may ask, which fields are checked, and what the answer carries.
import type { ApiError, Calendar } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "../../../../app";
import { createFakeDb, dbRefused } from "../../../../platform/db";
import type { Caller } from "../../../../platform/http";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";
import { errorTextWithoutId } from "../../../../platform/testing";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const MIKE = "0193b6a0-7c00-7000-8000-0000000000a1";
const ANN = "0193b6a0-7c00-7000-8000-0000000000a2";
const BOB = "0193b6a0-7c00-7000-8000-0000000000b0";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OTHER_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000b";
const TAKEN_JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const OPEN_JOB = "0193b6a0-7c00-7000-8000-0000000000c2";

/** Holds "12000" and "9500", as a random request id sometimes does. */
const REQUEST_ID = "0193b6a0-7c00-4000-8000-000120009500";

const callers: Record<string, Caller> = {
  olive: { userId: OLIVE, businesses: { [BUSINESS]: ["job.view_all", "job.assign"] } },
  mike: { userId: MIKE, businesses: { [BUSINESS]: ["job.accept", "job.update_status"] } },
  bob: { userId: BOB, businesses: { [OTHER_BUSINESS]: ["job.view_all", "job.assign"] } },
};

// Postgres writes timestamptz in jsonb with an offset and microseconds.
const savedJob = {
  id: TAKEN_JOB,
  status: "accepted",
  urgent: false,
  tech_id: MIKE,
  job_type: { name: "Car lockout", icon: "car" },
  address: "1 Main St",
  start: "2026-12-14T15:00:00.000000+00:00",
  minutes: 30,
  quoted_price_cents: null,
  offered_to: 0,
};

function setup(refuse = false, extraJobs: Record<string, unknown>[] = []) {
  const db = createFakeDb(() => {
    if (refuse) throw dbRefused("only someone who sees every job reads the calendar");
    return [
      {
        answer: {
          time_zone: "America/New_York",
          from: "2026-12-14",
          days: 1,
          techs: [
            { id: ANN, name: "Ann" },
            { id: MIKE, name: "Mike" },
          ],
          jobs: [
            { ...savedJob, customer_phone: "+15551112222", amount_cents: 18000 },
            {
              ...savedJob,
              id: OPEN_JOB,
              status: "offered",
              tech_id: null,
              start: "2026-12-14T17:00:00+00:00",
              minutes: 60,
            },
            ...extraJobs,
          ],
        },
      },
    ];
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
    app.request(`/v1/calendar?${query}`, {
      headers: { authorization: `Bearer ${token}`, "x-request-id": REQUEST_ID },
    });
  return { get, db };
}

const errorOf = async (response: Response) => ((await response.json()) as ApiError).error;

describe("GET /v1/calendar", () => {
  it("given a job accepted by a tech and scheduled today at 10:00 business time, when the owner asks the calendar for today, then it is in that tech's column starting 10:00 with its job type's length", async () => {
    const { get, db } = setup();

    const response = await get(`businessId=${BUSINESS}&from=2026-12-14`);

    expect(response.status).toBe(200);
    const body = (await response.json()) as Calendar;
    expect(body).toMatchObject({
      timeZone: "America/New_York",
      from: "2026-12-14",
      days: 1,
      techs: [
        { id: ANN, name: "Ann" },
        { id: MIKE, name: "Mike" },
      ],
    });
    expect(body.jobs[0]).toEqual({
      id: TAKEN_JOB,
      status: "accepted",
      urgent: false,
      techId: MIKE,
      jobType: { name: "Car lockout", icon: "car" },
      address: "1 Main St",
      start: "2026-12-14T15:00:00.000Z",
      minutes: 30,
      quotedPriceCents: null,
      offeredTo: 0,
    });
    expect(db.calls[0]).toMatchObject({ userId: OLIVE, params: [BUSINESS, "2026-12-14", 1] });
    expect(db.calls[0]?.text).toContain("jobs.calendar($1, $2, $3)");
  });

  it("given a job not taken yet (new or offered) scheduled today, when the owner asks the calendar, then it shows under Unassigned (no tech)", async () => {
    const { get } = setup();

    const response = await get(`businessId=${BUSINESS}&from=2026-12-14`);

    const body = (await response.json()) as Calendar;
    expect(body.jobs[1]).toMatchObject({ id: OPEN_JOB, status: "offered", techId: null });
  });

  it("given a calendar answer with a phone or money, when the owner asks the calendar, then no phone, customer or money is sent", async () => {
    const { get } = setup();

    const response = await get(`businessId=${BUSINESS}&from=2026-12-14`);

    expect(response.status).toBe(200);
    const text = await response.text();
    expect(text).not.toMatch(/customer|phone|amount/i);
  });

  it("given `days` 7, when the owner asks from a Monday, then the database is asked for those seven days", async () => {
    const { get, db } = setup();

    await get(`businessId=${BUSINESS}&from=2026-12-14&days=7`);

    expect(db.calls[0]?.params).toEqual([BUSINESS, "2026-12-14", 7]);
  });

  it.each([
    ["days 0", "from=2026-12-14&days=0"],
    ["days 8", "from=2026-12-14&days=8"],
    ["a wrong from", "from=2026-13-40"],
    ["a from that is not yyyy-mm-dd", "from=12%2F14%2F2026"],
  ])(
    "given `days` 0 or 8, or a wrong `from` (%s), when the owner asks, then the answer is 400 `validation_failed`",
    async (_, query) => {
      const { get, db } = setup();

      const response = await get(`businessId=${BUSINESS}&${query}`);

      expect(response.status).toBe(400);
      expect((await errorOf(response)).code).toBe("validation_failed");
      expect(db.calls).toHaveLength(0);
    },
  );

  it("given a person without `job.view_all` (a tech), when they ask the calendar, then the answer is 403", async () => {
    const { get, db } = setup();

    const response = await get(`businessId=${BUSINESS}&from=2026-12-14`, "mike");

    expect(response.status).toBe(403);
    expect((await errorOf(response)).code).toBe("permission_denied");
    expect(db.calls).toHaveLength(0);
  });

  it("given a token that still allows it but the database refuses (42501), when the owner asks the calendar, then the answer is 403 with no database words", async () => {
    const { get } = setup(true);

    const response = await get(`businessId=${BUSINESS}&from=2026-12-14`);

    expect(response.status).toBe(403);
    const text = await response.text();
    expect(JSON.parse(text).error.code).toBe("permission_denied");
    expect(text).not.toMatch(/sees every job/);
  });

  it("given someone not in the business, when they ask the calendar, then the answer is 404 `not_found`; their own business answers 200", async () => {
    const { get, db } = setup();

    const other = await get(`businessId=${BUSINESS}&from=2026-12-14`, "bob");
    const own = await get(`businessId=${OTHER_BUSINESS}&from=2026-12-14`, "bob");

    expect(other.status).toBe(404);
    expect((await errorOf(other)).code).toBe("not_found");
    expect(own.status).toBe(200);
    expect(db.calls).toHaveLength(1);
    expect(db.calls[0]?.params[0]).toBe(OTHER_BUSINESS);
  });
});

describe("GET /v1/calendar price and offer count (B264)", () => {
  const QUOTED_JOB = "0193b6a0-7c00-7000-8000-0000000000c3";
  const OFFERED_JOB = "0193b6a0-7c00-7000-8000-0000000000c4";
  const quoted = {
    ...savedJob,
    id: QUOTED_JOB,
    status: "new",
    tech_id: null,
    quoted_price_cents: 12000,
    offered_to: 0,
  };
  const offered = {
    ...savedJob,
    id: OFFERED_JOB,
    status: "offered",
    tech_id: null,
    quoted_price_cents: 9500,
    offered_to: 2,
  };
  const jobOf = (body: Calendar, id: string) => body.jobs.find((one) => one.id === id);

  it("given a `new` job quoted $120, when the owner asks the calendar, then the job reads quotedPriceCents 12000 and offeredTo 0", async () => {
    const { get } = setup(false, [quoted, offered]);

    const response = await get(`businessId=${BUSINESS}&from=2026-12-14`);

    expect(response.status).toBe(200);
    const body = (await response.json()) as Calendar;
    expect(jobOf(body, QUOTED_JOB)).toMatchObject({ quotedPriceCents: 12000, offeredTo: 0 });
    expect(jobOf(body, OFFERED_JOB)).toMatchObject({ quotedPriceCents: 9500, offeredTo: 2 });
  });

  it("given a job with no quoted price, when the calendar is asked, then quotedPriceCents is null", async () => {
    const { get } = setup(false, [quoted]);

    const response = await get(`businessId=${BUSINESS}&from=2026-12-14`);

    const body = (await response.json()) as Calendar;
    expect(jobOf(body, TAKEN_JOB)).toMatchObject({ quotedPriceCents: null, offeredTo: 0 });
    expect(jobOf(body, QUOTED_JOB)?.quotedPriceCents).toBe(12000);
  });

  it("given a person without `job.view_all` (a tech), when they ask the calendar, then they get 403 and no price or offer count", async () => {
    const { get, db } = setup(false, [quoted, offered]);

    const response = await get(`businessId=${BUSINESS}&from=2026-12-14`, "mike");

    expect(response.status).toBe(403);
    const text = await errorTextWithoutId(response, REQUEST_ID);
    expect(JSON.parse(text).error.code).toBe("permission_denied");
    expect(text).not.toMatch(/quotedPriceCents|offeredTo|12000|9500/);
    expect(db.calls).toHaveLength(0);
  });

  it("given a member of business B, when they ask the calendar of business A with A's id, then they get 404 and no price", async () => {
    const { get, db } = setup(false, [quoted, offered]);

    const response = await get(`businessId=${BUSINESS}&from=2026-12-14`, "bob");

    expect(response.status).toBe(404);
    const text = await errorTextWithoutId(response, REQUEST_ID);
    expect(JSON.parse(text).error.code).toBe("not_found");
    expect(text).not.toMatch(/quotedPriceCents|offeredTo|12000|9500/);
    expect(db.calls).toHaveLength(0);
  });
});
