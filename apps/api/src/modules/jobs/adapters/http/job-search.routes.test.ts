// Spec: agent-os/specs/2026-12-14-2130-search-filters (B24). Who sees which job and its
// customer, and the filters, live in jobs.search_jobs (supabase/tests/job_search.sql and
// job-search.routes.db.test.ts). These tests check the route: input, paging, the call to the
// database, and the answer.
//
// Database door the builder must match (positional, called as `select jobs.search_jobs($1..$19)`):
//   $1 business uuid|null, $2 term text|null, $3 statuses text[]|null, $4 tech_ids uuid[]|null,
//   $5 job_type_ids uuid[]|null, $6 customer uuid|null, $7 methods text[]|null,
//   $8 min_cents int|null, $9 max_cents int|null, $10 from_at ts|null, $11 to_at ts|null,
//   $12 after_start ts|null, $13 after_id uuid|null, $14 page_size int (limit + 1)
// It answers jsonb { items: [{ id, business_id, status, urgent, job_type { name, icon },
//   customer_id, customer_name, address, tech_id, tech_name, start, closed_at, amount_cents,
//   payment_method }], totals: [{ business_id, jobs, amount_cents }] } with up to page_size items.
import type { ApiError, JobSearchPage } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "../../../../app";
import { encodeCursor } from "../../../../platform/cursor";
import { createFakeDb, dbRefused } from "../../../../platform/db";
import type { Caller } from "../../../../platform/http";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const MIKE = "0193b6a0-7c00-7000-8000-0000000000a1";
const BOB = "0193b6a0-7c00-7000-8000-0000000000b0";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const SECOND_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000c";
const OTHER_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000b";
const CUSTOMER = "0193b6a0-7c00-7000-8000-0000000000d1";
const JOB_TYPE = "0193b6a0-7c00-7000-8000-0000000000e1";
const jobId = (n: number) => `0193b6a0-7c00-7000-8000-0000000001${String(n).padStart(2, "0")}`;

const callers: Record<string, Caller> = {
  olive: {
    userId: OLIVE,
    businesses: { [BUSINESS]: ["job.view_all"], [SECOND_BUSINESS]: ["job.view_all"] },
  },
  mike: { userId: MIKE, businesses: { [BUSINESS]: ["job.accept"] } },
  bob: { userId: BOB, businesses: { [OTHER_BUSINESS]: ["job.view_all"] } },
};

// Postgres writes timestamptz in jsonb with an offset and microseconds.
const startOf = (n: number) => `2026-12-14T${String(20 - n).padStart(2, "0")}:00:00.123456+00:00`;
const row = (n: number, more: Record<string, unknown> = {}) => ({
  id: jobId(n),
  business_id: BUSINESS,
  number: 1000 + n,
  status: "accepted",
  urgent: false,
  job_type: { name: "Car lockout", icon: "car" },
  customer_id: CUSTOMER,
  customer_name: "Maria Lopez",
  address: "2100 Ross Ave",
  tech_id: MIKE,
  tech_name: "Mike",
  start: startOf(n),
  closed_at: null,
  amount_cents: null,
  payment_method: null,
  unpaid_invoice: null,
  quoted_price_cents: null,
  tax_basis_points: null,
  notes: null,
  ...more,
});

function setup(rows: Record<string, unknown>[] = [row(1)], totals: unknown[] = []) {
  const db = createFakeDb(() => [{ answer: { items: rows, totals } }]);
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
  const search = (body: unknown, token: string | null = "olive") =>
    app.request("/v1/jobs/search", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
    });
  return { search, db };
}

const errorOf = async (response: Response) => ((await response.json()) as ApiError).error;

describe("POST /v1/jobs/search", () => {
  it("given an owner with jobs, when they search with no filters, then they get their business's live jobs newest start first, `limit` per page, and `nextCursor` reads the next page with no job twice or missing", async () => {
    const { search, db } = setup([row(1), row(2), row(3)]);

    const first = await search({ limit: 2 });

    expect(first.status).toBe(200);
    const page = (await first.json()) as JobSearchPage;
    expect(page.items.map((i) => i.id)).toEqual([jobId(1), jobId(2)]);
    expect(page.items[0]).toMatchObject({
      businessId: BUSINESS,
      customerName: "Maria Lopez",
      address: "2100 Ross Ave",
      techName: "Mike",
      jobType: { name: "Car lockout", icon: "car" },
      start: "2026-12-14T19:00:00.123Z",
    });
    expect(page.nextCursor).toEqual(expect.any(String));
    expect(db.calls[0]?.text).toContain("jobs.search_jobs(");
    expect(db.calls[0]?.userId).toBe(OLIVE);
    expect(db.calls[0]?.params[13]).toBe(3);
    expect(db.calls[0]?.params[11]).toBeNull();

    const { search: next, db: nextDb } = setup([row(3)]);
    await next({ limit: 2, cursor: page.nextCursor });

    // The second page starts after the last job shown, by (start, id).
    expect(new Date(String(nextDb.calls[0]?.params[11])).toISOString()).toBe(
      "2026-12-14T18:00:00.123Z",
    );
    expect(nextDb.calls[0]?.params[12]).toBe(jobId(2));
  });

  it("given the last page, when it is read, then `nextCursor` is null", async () => {
    const { search } = setup([row(1), row(2)]);

    const response = await search({ limit: 2 });

    const page = (await response.json()) as JobSearchPage;
    expect(page.items).toHaveLength(2);
    expect(page.nextCursor).toBeNull();
  });

  it("given a done job, when it is listed, then it shows its amount and payment method; a job not done shows null for both", async () => {
    const done = row(1, {
      status: "done",
      closed_at: "2026-12-14T19:30:00+00:00",
      amount_cents: 18000,
      payment_method: "cash",
    });
    const { search } = setup([done, row(2)]);

    const response = await search({});

    const page = (await response.json()) as JobSearchPage;
    expect(page.items[0]).toMatchObject({
      amountCents: 18000,
      paymentMethod: "cash",
      closedAt: "2026-12-14T19:30:00.000Z",
    });
    expect(page.items[1]).toMatchObject({ amountCents: null, paymentMethod: null });
  });

  it("given matching jobs on two pages, when the first page is read, then `totals` counts every matching job and sums the done amounts of every page", async () => {
    const { search } = setup(
      [row(1), row(2), row(3)],
      [{ business_id: BUSINESS, jobs: 23, amount_cents: 298000, unpaid_cents: 0 }],
    );

    const response = await search({ limit: 2 });

    const page = (await response.json()) as JobSearchPage;
    expect(page.items).toHaveLength(2);
    expect(page.totals).toEqual([
      { businessId: BUSINESS, jobs: 23, amountCents: 298000, unpaidCents: 0 },
    ]);
  });

  it("given a search and filters together, when they run, then only jobs matching the search and every filter come back (all given to the database)", async () => {
    const { search, db } = setup();

    await search({
      businessId: BUSINESS,
      q: "ross",
      statuses: ["done", "canceled"],
      techIds: [MIKE],
      jobTypeIds: [JOB_TYPE],
      customerId: CUSTOMER,
      paymentMethods: ["cash"],
      minAmountCents: 5000,
      maxAmountCents: 30000,
      from: "2026-12-01T00:00:00.000Z",
      to: "2027-01-01T00:00:00.000Z",
      limit: 10,
    });

    const p = db.calls[0]?.params ?? [];
    expect(p.slice(0, 7)).toEqual([
      BUSINESS,
      "ross",
      ["done", "canceled"],
      [MIKE],
      [JOB_TYPE],
      CUSTOMER,
      ["cash"],
    ]);
    expect(p.slice(7, 9)).toEqual([5000, 30000]);
    expect(new Date(String(p[9])).toISOString()).toBe("2026-12-01T00:00:00.000Z");
    expect(new Date(String(p[10])).toISOString()).toBe("2027-01-01T00:00:00.000Z");
    expect(p[13]).toBe(11);
  });

  it("given a person active in two businesses, when they search with no `businessId`, then jobs of both come in one list and `totals` has one line per business, never added together", async () => {
    const { search, db } = setup(
      [row(1), row(2, { business_id: SECOND_BUSINESS })],
      [
        { business_id: BUSINESS, jobs: 1, amount_cents: 100, unpaid_cents: 0 },
        { business_id: SECOND_BUSINESS, jobs: 1, amount_cents: 200, unpaid_cents: 0 },
      ],
    );

    const response = await search({});

    const page = (await response.json()) as JobSearchPage;
    expect(page.items.map((i) => i.businessId)).toEqual([BUSINESS, SECOND_BUSINESS]);
    expect(page.totals).toHaveLength(2);
    expect(db.calls[0]?.params[0]).toBeNull();
  });

  it("given a person active in two businesses, when they search with one `businessId`, then only that business's jobs and totals come back (the database is asked for that business)", async () => {
    const { search, db } = setup();

    await search({ businessId: SECOND_BUSINESS });

    expect(db.calls[0]?.params[0]).toBe(SECOND_BUSINESS);
  });

  it("given a user of business A, when they search with `businessId` of business B, then 404 `not_found`", async () => {
    const { search, db } = setup();

    const response = await search({ businessId: BUSINESS }, "bob");

    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
    expect(db.calls).toHaveLength(0);

    const own = await search({ businessId: OTHER_BUSINESS }, "bob");

    expect(own.status).toBe(200);
    expect(db.calls).toHaveLength(1);
  });

  it("given a tech, when they search with no filters, then the answer is 200 (the database keeps them to jobs they hold)", async () => {
    const { search, db } = setup();

    const response = await search({}, "mike");

    expect(response.status).toBe(200);
    expect(db.calls[0]?.userId).toBe(MIKE);
  });

  it("given a person turned off after their token was issued, when they search, then 403 `permission_denied` (the database's live check refuses)", async () => {
    const app = createApp({
      logger: createLogger("fatal"),
      errorReporter: createFakeErrorReporter(),
      verifyToken: async () => callers.olive as Caller,
      db: createFakeDb(() => {
        throw dbRefused("not a member of this business");
      }),
    });

    const response = await app.request("/v1/jobs/search", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: "Bearer olive" },
      body: JSON.stringify({ businessId: BUSINESS }),
    });

    expect(response.status).toBe(403);
    expect((await errorOf(response)).code).toBe("permission_denied");
  });

  it("given `minAmountCents` above `maxAmountCents`, when searching, then 400 `validation_failed` with path `maxAmountCents`", async () => {
    const { search, db } = setup();

    const response = await search({ minAmountCents: 30000, maxAmountCents: 5000 });

    expect(response.status).toBe(400);
    const error = await errorOf(response);
    expect(error.code).toBe("validation_failed");
    expect(error.details?.map((d) => d.path)).toContain("maxAmountCents");
    expect(db.calls).toHaveLength(0);
  });

  it("given `from` not before `to`, when searching, then 400 `validation_failed` with path `to`", async () => {
    const { search, db } = setup();

    const response = await search({
      from: "2026-12-14T00:00:00.000Z",
      to: "2026-12-14T00:00:00.000Z",
    });

    expect(response.status).toBe(400);
    const error = await errorOf(response);
    expect(error.code).toBe("validation_failed");
    expect(error.details?.map((d) => d.path)).toContain("to");
    expect(db.calls).toHaveLength(0);
  });

  it.each([
    ["a `q` of 1 character", { q: "a" }],
    ["a `q` over 100", { q: "a".repeat(101) }],
    ["an unknown status", { statuses: ["lost"] }],
    ["more than 50 tech ids", { techIds: Array.from({ length: 51 }, (_, n) => jobId(n)) }],
  ])(
    "given a `q` of 1 character or over 100, an unknown status, or more than 50 tech ids, when searching (%s), then 400 `validation_failed`",
    async (_, body) => {
      const { search, db } = setup();

      const response = await search(body);

      expect(response.status).toBe(400);
      expect((await errorOf(response)).code).toBe("validation_failed");
      expect(db.calls).toHaveLength(0);
    },
  );

  it.each([
    ["not ours", "not-ours"],
    ["year 0000", encodeCursor("0000-01-01T00:00:00Z", jobId(1))],
    ["offset +23:59", encodeCursor("2026-12-14T19:00:00+23:59", jobId(1))],
  ])(
    "given a cursor the API did not make (%s), when searching, then 400 `validation_failed`",
    async (_, cursor) => {
      const { search, db } = setup();

      const response = await search({ cursor });

      expect(response.status).toBe(400);
      const error = await errorOf(response);
      expect(error.code).toBe("validation_failed");
      expect(error.details?.map((d) => d.path)).toContain("cursor");
      expect(db.calls).toHaveLength(0);
    },
  );

  it("given no token, when searching, then 401 `not_signed_in`", async () => {
    const { search } = setup();

    const response = await search({}, null);

    expect(response.status).toBe(401);
    expect((await errorOf(response)).code).toBe("not_signed_in");
  });
});

// Spec: agent-os/specs/2026-12-18-2201-month-drilldown (B266). Database door grows to 19 args:
// $15 lead_sources text[], $16 weekdays int[], $17 hours int[], $18 done_from ts, $19 done_to ts.
// B497 adds $20 cancel_kinds text[], $21 canceled_from ts, $22 canceled_to ts. B564 adds $23 only_unpaid.
describe("POST /v1/jobs/search drill-down filters (B266)", () => {
  it("[R1] given doneFrom after doneTo, when POST /v1/jobs/search, then 400 validation_failed", async () => {
    const { search, db } = setup();

    const response = await search({
      doneFrom: "2026-12-01T00:00:00.000Z",
      doneTo: "2026-11-01T00:00:00.000Z",
    });

    expect(response.status).toBe(400);
    const error = await errorOf(response);
    expect(error.code).toBe("validation_failed");
    expect(error.details?.map((d) => d.path)).toContain("doneTo");
    expect(db.calls).toHaveLength(0);
  });

  it("[R2] given leadSources, weekdays, hours, doneFrom and doneTo, when the search runs, then the repo gets each one, and null for each left out", async () => {
    const { search, db } = setup();

    await search({
      leadSources: ["google"],
      weekdays: [6],
      hours: [9],
      doneFrom: "2026-11-01T05:00:00.000Z",
      doneTo: "2026-12-01T06:00:00.000Z",
    });
    await search({});

    const p = db.calls[0]?.params ?? [];
    expect(p).toHaveLength(23);
    expect(p[14]).toEqual(["google"]);
    expect(p[15]).toEqual([6]);
    expect(p[16]).toEqual([9]);
    expect(new Date(String(p[17])).toISOString()).toBe("2026-11-01T05:00:00.000Z");
    expect(new Date(String(p[18])).toISOString()).toBe("2026-12-01T06:00:00.000Z");
    expect(db.calls[1]?.params.slice(14)).toEqual(Array(9).fill(null));
    expect(db.calls[0]?.text).toContain("$23");
  });

  it("[P2] given an owner of A only, when they search with the new filters and businessId B, then 404 not_found", async () => {
    const { search, db } = setup();

    const response = await search(
      { businessId: BUSINESS, weekdays: [6], hours: [9], leadSources: ["google"] },
      "bob",
    );

    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
    expect(db.calls).toHaveLength(0);
  });
});
