// Spec: agent-os/specs/2026-12-15-0107-free-techs
// Spec: agent-os/specs/2026-12-18-1930-calendar-assign-header (B228: the answer's `job`)
// Overlap, free times and order live in jobs.free_techs (supabase/tests/free_techs.sql). These
// tests check the route: who may ask, which fields are checked, and what the answer carries.
import type { ApiError, FreeTechs } from "@jovi/shared";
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
const DANI = "0193b6a0-7c00-7000-8000-0000000000a3";
const BOB = "0193b6a0-7c00-7000-8000-0000000000b0";
const DEX = "0193b6a0-7c00-7000-8000-0000000000a4";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OTHER_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000b";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const BUSY_JOB = "0193b6a0-7c00-7000-8000-0000000000c2";
const OTHER_JOB = "0193b6a0-7c00-7000-8000-0000000000c3";

/** Holds "1852" and "9500", as a random request id sometimes does. */
const REQUEST_ID = "0193b6a0-7c00-4000-8000-000018529500";

const callers: Record<string, Caller> = {
  olive: {
    userId: OLIVE,
    businesses: { [BUSINESS]: ["job.view_all", "job.assign", "customer.view"] },
  },
  dex: { userId: DEX, businesses: { [BUSINESS]: ["job.view_all", "job.assign"] } },
  mike: { userId: MIKE, businesses: { [BUSINESS]: ["job.accept", "job.update_status"] } },
  bob: { userId: BOB, businesses: { [OTHER_BUSINESS]: ["job.view_all", "job.assign"] } },
};

// What jobs.free_techs answers: snake_case jsonb, timestamptz with an offset and microseconds.
const savedAnswer = {
  job_id: JOB,
  time_zone: "America/New_York",
  start: "2026-12-15T22:00:00.000000+00:00",
  minutes: 60,
  // B228: job #1852 for Jordan Patel, quoted $95, offered to 2 techs.
  job: { number: 1852, customer_name: "Jordan Patel", quoted_price_cents: 9500, offered_to: 2 },
  techs: [
    {
      id: DANI,
      name: "Dani",
      current: true,
      overlap_minutes: 0,
      free_from: "2026-12-15T20:10:00+00:00",
      free_until: "2026-12-16T00:00:00+00:00",
      jobs_that_day: 3,
      clashes: [],
    },
    {
      id: ANN,
      name: "Ann",
      current: false,
      overlap_minutes: 0,
      free_from: null,
      free_until: null,
      jobs_that_day: 0,
      clashes: [],
    },
    {
      id: MIKE,
      name: "Mike",
      current: false,
      overlap_minutes: 30,
      free_from: null,
      free_until: null,
      jobs_that_day: 1,
      clashes: [{ job_id: BUSY_JOB, start: "2026-12-15T21:30:00.000000+00:00", minutes: 60 }],
    },
  ],
};

type Answer = "found" | "none" | "refused" | "extra fields";
type SavedJob = (typeof savedAnswer)["job"];
type JobRow = { [K in keyof SavedJob]: SavedJob[K] | null };

function setup(answer: Answer = "found", job: Partial<JobRow> = {}) {
  const db = createFakeDb(() => {
    if (answer === "refused") throw dbRefused("only someone who can assign jobs asks who is free");
    if (answer === "none") return [{ answer: null }];
    if (answer === "extra fields") {
      const [first, ...rest] = savedAnswer.techs;
      return [
        {
          answer: {
            ...savedAnswer,
            customer_phone: "+15551112222",
            job: {
              ...savedAnswer.job,
              customer_phone: "+15551112222",
              address: "1 Main St",
              notes: "Gate code 1234",
              amount_cents: 18000,
            },
            techs: [
              { ...first, phone: "+15553334444", amount_cents: 18000 },
              ...rest.map((t) => ({
                ...t,
                clashes: t.clashes.map((c) => ({
                  ...c,
                  address: "1 Main St",
                  customer_name: "Carla",
                  job_type: { name: "Rekey", icon: "key" },
                })),
              })),
            ],
          },
        },
      ];
    }
    return [{ answer: { ...savedAnswer, job: { ...savedAnswer.job, ...job } } }];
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
  const get = (jobId: string, businessId: string, token = "olive") =>
    app.request(`/v1/jobs/${jobId}/free-techs?businessId=${businessId}`, {
      headers: { authorization: `Bearer ${token}`, "x-request-id": REQUEST_ID },
    });
  return { get, db };
}

const errorOf = async (response: Response) => ((await response.json()) as ApiError).error;

describe("GET /v1/jobs/{jobId}/free-techs", () => {
  it("given a job today 17:00 for 60 min, when the owner asks who is free, then the job's `start`, `minutes` and the business `timeZone` are in the answer, and the database is asked for that business and job", async () => {
    const { get, db } = setup();

    const response = await get(JOB, BUSINESS);

    expect(response.status).toBe(200);
    const body = (await response.json()) as FreeTechs;
    expect(body).toMatchObject({
      jobId: JOB,
      timeZone: "America/New_York",
      start: "2026-12-15T22:00:00.000Z",
      minutes: 60,
    });
    expect(db.calls[0]).toMatchObject({ userId: OLIVE, params: [BUSINESS, JOB] });
    expect(db.calls[0]?.text).toContain("jobs.free_techs($1, $2)");
  });

  it("given Mike holds an accepted job 16:30 to 17:30, when the owner asks for a job 17:00 for 60 min, then Mike has `overlapMinutes` 30 and one clash with that job's id, start and minutes", async () => {
    const { get } = setup();

    const response = await get(JOB, BUSINESS);

    const body = (await response.json()) as FreeTechs;
    expect(body.techs.find((t) => t.id === MIKE)).toEqual({
      id: MIKE,
      name: "Mike",
      current: false,
      overlapMinutes: 30,
      freeFrom: null,
      freeUntil: null,
      jobsThatDay: 1,
      clashes: [{ jobId: BUSY_JOB, start: "2026-12-15T21:30:00.000Z", minutes: 60 }],
    });
  });

  it("given Dani's jobs end 13:00 and 15:10 and start 19:00 that day, when the owner asks for a job 17:00 for 60 min, then Dani's `freeFrom` is 15:10 and `freeUntil` is 19:00", async () => {
    const { get } = setup();

    const response = await get(JOB, BUSINESS);

    const body = (await response.json()) as FreeTechs;
    expect(body.techs.find((t) => t.id === DANI)).toMatchObject({
      freeFrom: "2026-12-15T20:10:00.000Z",
      freeUntil: "2026-12-16T00:00:00.000Z",
    });
  });

  it("given free and overlapping techs, when the owner asks, then the database's order is kept (free first, then fewer overlap minutes, then by name), and the holder has `current` true", async () => {
    const { get } = setup();

    const response = await get(JOB, BUSINESS);

    const body = (await response.json()) as FreeTechs;
    expect(body.techs.map((t) => [t.name, t.current])).toEqual([
      ["Dani", true],
      ["Ann", false],
      ["Mike", false],
    ]);
  });

  // Spec: agent-os/specs/2026-12-22-1805-open-offers (B376)
  it("given the techs, then each has how many jobs they hold on the job's day, in the business time zone", async () => {
    const { get } = setup();

    const response = await get(JOB, BUSINESS);

    const body = (await response.json()) as FreeTechs;
    expect(body.techs.map((t) => [t.name, t.jobsThatDay])).toEqual([
      ["Dani", 3],
      ["Ann", 0],
      ["Mike", 1],
    ]);
  });

  it("given any tech in the answer, when it is read, then it has only id, name, current, overlap minutes, free times, jobs that day and clash job ids and times: no customer, address, phone, money or job type", async () => {
    const { get } = setup("extra fields");

    const response = await get(JOB, BUSINESS);

    expect(response.status).toBe(200);
    const body = (await response.json()) as FreeTechs;
    // B228: the answer's `job` names the customer; the techs never do.
    const text = JSON.stringify(body.techs);
    expect(text).not.toMatch(/customer|phone|address|amount|cents|jobType|job_type|Carla|Main St/i);
    for (const tech of body.techs) {
      expect(Object.keys(tech).sort()).toEqual([
        "clashes",
        "current",
        "freeFrom",
        "freeUntil",
        "id",
        "jobsThatDay",
        "name",
        "overlapMinutes",
      ]);
      for (const clash of tech.clashes) {
        expect(Object.keys(clash).sort()).toEqual(["jobId", "minutes", "start"]);
      }
    }
  });

  it.each([
    ["a jobId that is not a UUID", "not-a-job", BUSINESS],
    ["a businessId that is not a UUID", JOB, "not-a-business"],
  ])(
    "given a `jobId` or `businessId` that is not a UUID (%s), when the owner asks, then the answer is 400 `validation_failed`",
    async (_, jobId, businessId) => {
      const { get, db } = setup();

      const response = await get(jobId, businessId);

      expect(response.status).toBe(400);
      expect((await errorOf(response)).code).toBe("validation_failed");
      expect(db.calls).toHaveLength(0);
    },
  );

  it("given no such job in the business, or a deleted one, when the owner asks, then the answer is 404 `not_found`", async () => {
    const { get, db } = setup("none");

    const response = await get(JOB, BUSINESS);

    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
    expect(db.calls[0]?.params).toEqual([BUSINESS, JOB]);
  });

  it("given a person without `job.assign` (a tech), when they ask, then the answer is 403", async () => {
    const { get, db } = setup();

    const response = await get(JOB, BUSINESS, "mike");

    expect(response.status).toBe(403);
    expect((await errorOf(response)).code).toBe("permission_denied");
    expect(db.calls).toHaveLength(0);
  });

  it("given a token that still allows it but the database refuses (42501), when the owner asks, then the answer is 403 with no database words", async () => {
    const { get } = setup("refused");

    const response = await get(JOB, BUSINESS);

    expect(response.status).toBe(403);
    const text = await response.text();
    expect(JSON.parse(text).error.code).toBe("permission_denied");
    expect(text).not.toMatch(/can assign jobs/);
  });

  it("given someone not in the business, when they ask, then the answer is 404 `not_found`; their own business answers 200", async () => {
    const { get, db } = setup();

    const other = await get(JOB, BUSINESS, "bob");
    const own = await get(JOB, OTHER_BUSINESS, "bob");

    expect(other.status).toBe(404);
    expect((await errorOf(other)).code).toBe("not_found");
    expect(own.status).toBe(200);
    expect(db.calls).toHaveLength(1);
    expect(db.calls[0]?.params).toEqual([OTHER_BUSINESS, JOB]);
  });

  it("given two businesses, when the owner of A asks about a job of B with A's id, then the answer is 404", async () => {
    const { get, db } = setup("none");

    const response = await get(OTHER_JOB, BUSINESS);

    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
    expect(db.calls[0]?.params).toEqual([BUSINESS, OTHER_JOB]);
  });
});

describe("GET /v1/jobs/{jobId}/free-techs job header (B228)", () => {
  it('given job #1852 for customer Jordan Patel, quoted $95, offered to 2 techs, when an owner with `job.assign` and `customer.view` asks its free techs, then the answer\'s `job` reads number 1852, customerName "Jordan Patel", quotedPriceCents 9500 and offeredTo 2', async () => {
    const { get } = setup();

    const response = await get(JOB, BUSINESS);

    expect(response.status).toBe(200);
    const body = (await response.json()) as FreeTechs;
    expect(body.job).toEqual({
      number: 1852,
      customerName: "Jordan Patel",
      quotedPriceCents: 9500,
      offeredTo: 2,
    });
  });

  it("given a job with status `new`, `accepted` or `on_the_way` (no open offer), when its free techs are asked, then `job.offeredTo` is 0", async () => {
    const { get } = setup("found", { offered_to: 0 });

    const response = await get(JOB, BUSINESS);

    const body = (await response.json()) as FreeTechs;
    expect(body.job?.offeredTo).toBe(0);
  });

  it("given a job with no quoted price, when its free techs are asked, then `job.quotedPriceCents` is null", async () => {
    const { get } = setup("found", { quoted_price_cents: null });

    const response = await get(JOB, BUSINESS);

    expect(response.status).toBe(200);
    const body = (await response.json()) as FreeTechs;
    expect(body.job).toMatchObject({ number: 1852, quotedPriceCents: null });
  });

  it("given a caller with `job.assign` but not `customer.view`, when they ask free techs, then `job.customerName` is null and the rest of the answer is the same", async () => {
    const { get } = setup("found", { customer_name: null });

    const response = await get(JOB, BUSINESS, "dex");

    expect(response.status).toBe(200);
    const body = (await response.json()) as FreeTechs;
    expect(body.job).toEqual({
      number: 1852,
      customerName: null,
      quotedPriceCents: 9500,
      offeredTo: 2,
    });
    expect(body.techs.map((t) => t.name)).toEqual(["Dani", "Ann", "Mike"]);
  });

  it("given a job whose customer was erased or has no saved name, when its free techs are asked, then `job.customerName` is null", async () => {
    const { get } = setup("found", { customer_name: null });

    const response = await get(JOB, BUSINESS);

    const body = (await response.json()) as FreeTechs;
    expect(body.job).toMatchObject({ number: 1852, customerName: null });
  });

  it("given the answer, when it is read, then `job` carries only number, customerName, quotedPriceCents and offeredTo (no phone, address or notes)", async () => {
    const { get } = setup("extra fields");

    const response = await get(JOB, BUSINESS);

    expect(response.status).toBe(200);
    const body = (await response.json()) as FreeTechs;
    expect(Object.keys(body.job ?? {}).sort()).toEqual([
      "customerName",
      "number",
      "offeredTo",
      "quotedPriceCents",
    ]);
    expect(JSON.stringify(body)).not.toMatch(/phone|address|notes|Gate code|amount|5551112222/i);
  });

  it("given a caller without `job.assign`, when they ask free techs, then they get no job number, customer or price", async () => {
    const { get, db } = setup();

    const response = await get(JOB, BUSINESS, "mike");

    expect(response.ok).toBe(false);
    expect(await errorTextWithoutId(response, REQUEST_ID)).not.toMatch(/1852|Jordan|9500/);
    expect(db.calls).toHaveLength(0);
  });

  it("given a member of business B, when they ask free techs of a job of business A with A's id, then they get 404 and no job number, customer or price", async () => {
    const { get, db } = setup();

    const response = await get(JOB, BUSINESS, "bob");

    expect(response.status).toBe(404);
    expect(await errorTextWithoutId(response, REQUEST_ID)).not.toMatch(/1852|Jordan|9500/);
    expect(db.calls).toHaveLength(0);
  });
});
