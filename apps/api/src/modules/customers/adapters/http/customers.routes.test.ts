import type { ApiError, CustomerCard } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "../../../../app";
import { createFakeDb, dbRefused } from "../../../../platform/db";
import type { Caller } from "../../../../platform/http";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";
import { errorTextWithoutId } from "../../../../platform/testing";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OTHER_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000b";
const CARLA = "0193b6a0-7c00-7000-8000-0000000000e1";
const DAN = "0193b6a0-7c00-7000-8000-0000000000e2";

/** Holds "18000", as a random request id sometimes does. */
const REQUEST_ID = "0193b6a0-7c00-4000-8000-000000018000";

const callers: Record<string, Caller> = {
  olive: {
    userId: OLIVE,
    businesses: { [BUSINESS]: ["customer.view", "customer.erase", "job.create"] },
  },
  ann: { userId: ANN, businesses: { [BUSINESS]: ["job.accept"] } },
};

/**
 * A database that answers like customers.find_by_phone: Carla saved as +15551234567 with a done
 * job of 18000 cents, Dan saved as +15552223333 with past jobs but no done job.
 */
function setup(refuse = false) {
  const db = createFakeDb((_text, params) => {
    // What customers.find_by_phone raises when the live rights no longer allow customer.view.
    if (refuse) throw dbRefused("no customer.view");
    if (params[1] === "+15552223333") {
      return [
        {
          answer: {
            outcome: "found",
            id: DAN,
            business_id: params[0],
            phone: "+15552223333",
            name: "Dan",
            last_address: "4 Pine St, Austin",
            job_count: 2,
            email: null,
            company: null,
            properties: [],
            last_job_amount_cents: null,
          },
        },
      ];
    }
    if (params[1] !== "+15551234567") return [{ answer: { outcome: "not_found" } }];
    return [
      {
        answer: {
          outcome: "found",
          id: CARLA,
          business_id: params[0],
          phone: "+15551234567",
          name: "Carla",
          last_address: "9 Oak Ave, Austin",
          job_count: 3,
          email: null,
          company: null,
          properties: [],
          last_job_amount_cents: 18000,
        },
      },
    ];
  });
  const app = createApp({
    logger: createLogger("fatal"),
    errorReporter: createFakeErrorReporter(),
    verifyToken: async (token) => {
      const caller = callers[token];
      if (!caller) throw new Error("unknown test token");
      return caller;
    },
    db,
  });
  const lookup = (payload: unknown, token: string | null) =>
    app.request("/v1/customers/lookup", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-request-id": REQUEST_ID,
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(payload),
    });
  const erase = (customerId: string, payload: unknown, token: string) =>
    app.request(`/v1/customers/${customerId}/erase`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    });
  return { lookup, erase, db };
}

const carla = {
  id: CARLA,
  businessId: BUSINESS,
  phone: "+15551234567",
  name: "Carla",
  pastJobCount: 3,
  email: null,
  company: null,
  properties: [],
  lastAddress: "9 Oak Ave, Austin",
  lastJobAmountCents: 18000,
};
const errorOf = async (response: Response) => ((await response.json()) as ApiError).error;

describe("POST /v1/customers/lookup", () => {
  it('given an owner, when they look up "(555) 123-4567" and the customer was saved as "+15551234567", then they get 200 with the name, last address and past job count', async () => {
    const { lookup, db } = setup();
    const response = await lookup({ businessId: BUSINESS, phone: "(555) 123-4567" }, "olive");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ customer: carla });
    expect(db.calls[0]?.userId).toBe(OLIVE);
  });

  it("Given an owner and a customer with a done job of 18000 cents, when they look up the phone, then they get 200 with lastJobAmountCents 18000 next to the past job count", async () => {
    const { lookup } = setup();

    const response = await lookup({ businessId: BUSINESS, phone: "5551234567" }, "olive");

    expect(response.status).toBe(200);
    const { customer } = (await response.json()) as {
      customer: { pastJobCount: number; lastJobAmountCents: number | null };
    };
    expect(customer).toMatchObject({ pastJobCount: 3, lastJobAmountCents: 18000 });
  });

  it("Given a customer with no done job, when the owner looks them up, then lastJobAmountCents is null", async () => {
    const { lookup } = setup();

    const response = await lookup({ businessId: BUSINESS, phone: "5552223333" }, "olive");

    expect(response.status).toBe(200);
    const { customer } = (await response.json()) as {
      customer: Record<string, unknown> | null;
    };
    expect(customer).toHaveProperty("lastJobAmountCents", null);
    expect(customer).toMatchObject({ name: "Dan", pastJobCount: 2 });
  });

  it("Given a phone with no customer, when the owner looks it up, then the answer is still 200 with customer null", async () => {
    const { lookup } = setup();

    const response = await lookup({ businessId: BUSINESS, phone: "5550000000" }, "olive");

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ customer: null });
  });

  it("Given a tech, when they look up a customer, then the answer is 403 and no amount comes back", async () => {
    const { lookup, db } = setup();

    const response = await lookup({ businessId: BUSINESS, phone: "5551234567" }, "ann");

    expect(response.status).toBe(403);
    const body = await errorTextWithoutId(response, REQUEST_ID);
    expect((JSON.parse(body) as ApiError).error.code).toBe("permission_denied");
    expect(body).not.toContain("18000");
    expect(body).not.toContain("lastJobAmountCents");
    expect(db.calls).toEqual([]);
  });

  it('given an owner, when they look up "5551234567", then the same customer comes back', async () => {
    const { lookup } = setup();
    const response = await lookup({ businessId: BUSINESS, phone: "5551234567" }, "olive");
    expect(await response.json()).toEqual({ customer: carla });
  });

  it("given a phone that is not a phone, when it is looked up, then the answer is 400", async () => {
    const { lookup, db } = setup();
    const response = await lookup({ businessId: BUSINESS, phone: "12" }, "olive");
    expect(response.status).toBe(400);
    expect((await errorOf(response)).code).toBe("validation_failed");
    expect(db.calls).toEqual([]);
  });

  it("given a caller whose token still lists customer.view, when the database refuses the lookup with 42501, then they get 403 permission_denied and the answer does not show the database's message", async () => {
    const { lookup } = setup(true);
    const response = await lookup({ businessId: BUSINESS, phone: "5551234567" }, "olive");
    expect(response.status).toBe(403);
    const error = await errorOf(response);
    expect(error.code).toBe("permission_denied");
    expect(JSON.stringify(error)).not.toContain("no customer.view");
  });

  it("given a business the caller is not in, when they look up a customer in it, then the answer is 404", async () => {
    const { lookup, db } = setup();
    const response = await lookup({ businessId: OTHER_BUSINESS, phone: "5551234567" }, "olive");
    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
    expect(db.calls).toEqual([]);
  });

  it("given no token, when a customer is looked up, then the answer is 401", async () => {
    const { lookup } = setup();
    const response = await lookup({ businessId: BUSINESS, phone: "5551234567" }, null);
    expect(response.status).toBe(401);
    expect((await errorOf(response)).code).toBe("not_signed_in");
  });
});

describe("POST /v1/customers/{customerId}/erase", () => {
  it("Given a body without businessId or a customerId that is not a UUID, when the owner calls erase, then the answer is 400 validation_failed", async () => {
    const { erase, db } = setup();

    const noBusiness = await erase(CARLA, {}, "olive");
    const badId = await erase("not-a-uuid", { businessId: BUSINESS }, "olive");

    expect(noBusiness.status).toBe(400);
    expect((await errorOf(noBusiness)).code).toBe("validation_failed");
    expect(badId.status).toBe(400);
    expect((await errorOf(badId)).code).toBe("validation_failed");
    expect(db.calls).toEqual([]);
  });

  it("Given a tech of the business, when they call erase, then the answer is 403 permission_denied and the customer is unchanged", async () => {
    const { erase, db } = setup();

    const response = await erase(CARLA, { businessId: BUSINESS }, "ann");

    expect(response.status).toBe(403);
    expect((await errorOf(response)).code).toBe("permission_denied");
    expect(db.calls).toEqual([]);
  });
});

// Spec: agent-os/specs/2026-12-15-0157-customer-history (B25). Who sees which customer, the
// search rules and the money sums live in the database (supabase/tests/customer_history.sql and
// customer-history.routes.db.test.ts). These tests check the routes: input, paging, the call to
// the database, and the answer.
//
// Database doors the builder must match:
//   `select customers.list($1..$8) as answer`: $1 business uuid|null (null = every business
//   the caller may see), $2 term text|null (the trimmed q), $3 digits text|null (digits of q, only
//   when q has 4 or more), $4 after_created ts|null, $5 after_id uuid|null, $6 page_size
//   (limit + 1), $7 sort, $8 filters as json text|null (B1002). Answers jsonb { items: [{ id, business_id, name, phone, past_job_count,
//   spent_cents, last_address, last_job: { start, job_type } | null, created_at, at }], total } with
//   up to page_size items (last_address and last_job: B105; at, where the row stands: B580).
//   `select customers.by_id($1, $2) as answer`: $1 business, $2 customer. Answers
//   { outcome: "found", id, business_id, phone, name, last_address, job_count, email, spent_cents,
//   last_job: { start, job_type } | null, created_at } (the last three: B502, as in
//   customers.search) or { outcome: "not_found" }.
describe("customer history (B25)", () => {
  const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
  const MIKE = "0193b6a0-7c00-7000-8000-0000000000a1";
  const BOB = "0193b6a0-7c00-7000-8000-0000000000b0";
  const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
  const SECOND_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000c";
  const OTHER_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000b";
  const MARIA = "0193b6a0-7c00-7000-8000-0000000000e1";
  const customerId = (n: number) =>
    `0193b6a0-7c00-7000-8000-0000000002${String(n).padStart(2, "0")}`;

  interface ListPage {
    items: {
      id: string;
      businessId: string;
      name: string | null;
      phone: string;
      pastJobCount: number;
      spentCents: number;
      lastAddress: string | null;
      lastJob: { start: string; jobType: string } | null;
    }[];
    nextCursor: string | null;
    total: number;
  }

  const callers: Record<string, Caller> = {
    olive: {
      userId: OLIVE,
      businesses: {
        [BUSINESS]: ["customer.view"],
        [SECOND_BUSINESS]: ["customer.view"],
      },
    },
    mike: { userId: MIKE, businesses: { [BUSINESS]: ["job.accept"] } },
    bob: { userId: BOB, businesses: { [OTHER_BUSINESS]: ["customer.view"] } },
  };

  // Postgres writes timestamptz in jsonb with an offset and microseconds.
  const createdOf = (n: number) =>
    `2026-12-14T${String(20 - n).padStart(2, "0")}:00:00.123456+00:00`;
  const row = (n: number, more: Record<string, unknown> = {}) => ({
    id: customerId(n),
    business_id: BUSINESS,
    name: "Maria Lopez",
    company: null,
    phone: "+15551234567",
    past_job_count: 4,
    spent_cents: 22550,
    owes_cents: null,
    last_address: "2100 Ross Ave",
    last_job: { start: "2026-12-11T16:00:00.123456+00:00", job_type: "Lockout" },
    created_at: createdOf(n),
    at: createdOf(n),
    ...more,
  });

  const found = (businessId: string) => ({
    outcome: "found",
    id: MARIA,
    business_id: businessId,
    phone: "+15551234567",
    name: "Maria Lopez",
    last_address: "2100 Ross Ave",
    job_count: 4,
    email: null,
    company: null,
    properties: [],
    spent_cents: 22550,
    last_job: { start: "2026-12-11T16:00:00.123456+00:00", job_type: "Lockout" },
    created_at: createdOf(1),
    email_added_by: null,
  });

  function setup(rows: Record<string, unknown>[] = [row(1)], total = rows.length) {
    const db = createFakeDb((text) => [
      {
        answer: text.includes("customers.by_id(") ? found(BUSINESS) : { items: rows, total },
      },
    ]);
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
    const headers = (token: string | null) => ({
      "content-type": "application/json",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    });
    const search = (body: unknown, token: string | null = "olive") =>
      app.request("/v1/customers/search", {
        method: "POST",
        headers: headers(token),
        body: JSON.stringify(body),
      });
    const get = (id: string, query: string, token: string | null = "olive") =>
      app.request(`/v1/customers/${id}${query}`, { headers: headers(token) });
    return { search, get, db, app };
  }

  const errorOf = async (response: Response) => ((await response.json()) as ApiError).error;

  describe("POST /v1/customers/search", () => {
    // Spec: agent-os/specs/2026-12-24-0910-customers-last-served (B580)
    it("Given another word in `order`, then 400 `validation_failed` on `order`", async () => {
      const { search, db } = setup();

      const response = await search({ order: "newest" });

      const { error } = (await response.json()) as ApiError;
      expect(response.status).toBe(400);
      expect(error.code).toBe("validation_failed");
      expect(JSON.stringify(error)).toContain('"order"');
      expect(db.calls).toEqual([]);
    });

    it("Given a member without `customer.view`, when they ask for the customers by last job, then 403; given a business they are not in, then 404", async () => {
      const { search, db } = setup();

      const member = await search({ businessId: BUSINESS, order: "last_job" }, "mike");
      const stranger = await search({ businessId: OTHER_BUSINESS, order: "last_job" });

      expect([member.status, stranger.status]).toEqual([403, 404]);
      expect(db.calls).toEqual([]);
    });

    it("given an owner with customers, when they list with no search, then they get their business's customers newest first, `limit` per page, and `nextCursor` reads the next page with no customer twice or missing; the last page has `nextCursor` null", async () => {
      const { search, db } = setup([row(1), row(2), row(3)]);

      const first = await search({ limit: 2 });

      expect(first.status).toBe(200);
      const page = (await first.json()) as ListPage;
      expect(page.items.map((i) => i.id)).toEqual([customerId(1), customerId(2)]);
      expect(page.items[0]).toEqual({
        id: customerId(1),
        businessId: BUSINESS,
        name: "Maria Lopez",
        company: null,
        phone: "+15551234567",
        pastJobCount: 4,
        spentCents: 22550,
        owesCents: null,
        lastAddress: "2100 Ross Ave",
        lastJob: { start: "2026-12-11T16:00:00.123Z", jobType: "Lockout" },
      });
      expect(page.nextCursor).toEqual(expect.any(String));
      expect(db.calls[0]?.text).toContain("customers.list(");
      expect(db.calls[0]?.userId).toBe(OLIVE);
      expect(db.calls[0]?.params[5]).toBe(3);
      expect(db.calls[0]?.params[3]).toBeNull();

      const { search: next, db: nextDb } = setup([row(3)]);
      const second = await next({ limit: 2, cursor: page.nextCursor });

      // The second page starts after the last customer shown, by (created_at, id).
      expect(new Date(String(nextDb.calls[0]?.params[3])).toISOString()).toBe(
        "2026-12-14T18:00:00.123Z",
      );
      expect(nextDb.calls[0]?.params[4]).toBe(customerId(2));
      expect(((await second.json()) as ListPage).nextCursor).toBeNull();
    });

    // Spec: agent-os/specs/2026-12-15-0555-web-customers (B105). Which job is newest, deleted
    // jobs and businesses are the database's (supabase/tests/customer_history.sql); here the
    // route passes on what it answers.
    it('Given a customer whose last address is "2100 Ross Ave", when the owner lists customers, then the row\'s `lastAddress` is "2100 Ross Ave"; a customer with no saved address has `lastAddress` null', async () => {
      const { search } = setup([row(1), row(2, { last_address: null })]);

      const response = await search({});

      const page = (await response.json()) as ListPage;
      expect(response.status).toBe(200);
      expect(page.items.map((i) => i.lastAddress)).toEqual(["2100 Ross Ave", null]);
    });

    it('Given a customer with a done job starting Dec 11 (Lockout) and a canceled job starting Dec 15 (Rekey), when listed, then `lastJob` is the Dec 15 start with `jobType` "Rekey"', async () => {
      const { search } = setup([
        row(1, { last_job: { start: "2026-12-15T16:00:00+00:00", job_type: "Rekey" } }),
      ]);

      const response = await search({});

      const page = (await response.json()) as ListPage;
      expect(response.status).toBe(200);
      expect(page.items[0]?.lastJob).toEqual({
        start: "2026-12-15T16:00:00.000Z",
        jobType: "Rekey",
      });
    });

    it("Given a customer whose newest job is deleted, when listed, then `lastJob` is their newest live job; with no live job, then `lastJob` is null", async () => {
      const { search } = setup([row(1), row(2, { last_job: null })]);

      const response = await search({});

      const page = (await response.json()) as ListPage;
      expect(response.status).toBe(200);
      expect(page.items.map((i) => i.lastJob)).toEqual([
        { start: "2026-12-11T16:00:00.123Z", jobType: "Lockout" },
        null,
      ]);
    });

    it("Given a person with customer.view in A and B and one customer in each with jobs, when they list with no `businessId`, then each row's `lastJob` comes from its own business only", async () => {
      const { search, db } = setup([
        row(1, { last_job: { start: "2026-12-11T16:00:00+00:00", job_type: "Lockout" } }),
        row(2, {
          business_id: SECOND_BUSINESS,
          last_job: { start: "2026-12-15T16:00:00+00:00", job_type: "Rekey" },
        }),
      ]);

      const response = await search({});

      const page = (await response.json()) as ListPage;
      expect(db.calls[0]?.params[0]).toBeNull();
      expect(page.items.map((i) => [i.businessId, i.lastJob?.jobType])).toEqual([
        [BUSINESS, "Lockout"],
        [SECOND_BUSINESS, "Rekey"],
      ]);
    });

    it("given matching customers on two pages, when the first page is read, then `total` counts every matching customer", async () => {
      const { search } = setup([row(1), row(2), row(3)], 23);

      const response = await search({ limit: 2 });

      const page = (await response.json()) as ListPage;
      expect(page.items).toHaveLength(2);
      expect(page.total).toBe(23);
    });

    it('given a customer with phone +15551234567, when the owner searches "1234" or "555-12 34", then that customer is found (only digits count)', async () => {
      const { search, db } = setup();

      await search({ q: "1234" });
      await search({ q: "555-12 34" });

      expect(db.calls[0]?.params.slice(1, 3)).toEqual(["1234", "1234"]);
      expect(db.calls[1]?.params.slice(1, 3)).toEqual(["555-12 34", "5551234"]);
    });

    it("given a search of 3 digits, when it runs, then it does not match phones", async () => {
      const { search, db } = setup();

      await search({ q: "123" });

      expect(db.calls[0]?.params[1]).toBe("123");
      expect(db.calls[0]?.params[2]).toBeNull();
    });

    it("given a person active in two businesses, when they list with no `businessId`, then customers of both come in one list, each with its own `businessId` and `spentCents` of that business only", async () => {
      const { search, db } = setup([
        row(1, { spent_cents: 100 }),
        row(2, { business_id: SECOND_BUSINESS, spent_cents: 200 }),
      ]);

      const response = await search({});

      const page = (await response.json()) as ListPage;
      expect(page.items.map((i) => [i.businessId, i.spentCents])).toEqual([
        [BUSINESS, 100],
        [SECOND_BUSINESS, 200],
      ]);
      expect(db.calls[0]?.params[0]).toBeNull();
    });

    it("given a person active in two businesses, when they list with one `businessId`, then the database is asked for that business only", async () => {
      const { search, db } = setup();

      await search({ businessId: SECOND_BUSINESS });

      expect(db.calls[0]?.params[0]).toBe(SECOND_BUSINESS);
    });

    it("given a user of business A, when they list with `businessId` of business B, then 404 `not_found`", async () => {
      const { search, db } = setup();

      const response = await search({ businessId: BUSINESS }, "bob");

      expect(response.status).toBe(404);
      expect((await errorOf(response)).code).toBe("not_found");
      expect(db.calls).toHaveLength(0);

      const own = await search({ businessId: OTHER_BUSINESS }, "bob");

      expect(own.status).toBe(200);
      expect(db.calls).toHaveLength(1);
    });

    it("given a tech (no customer.view), when they list with their own `businessId`, then 403 `permission_denied` and the database is not asked", async () => {
      const { search, db } = setup();

      const response = await search({ businessId: BUSINESS }, "mike");

      expect(response.status).toBe(403);
      expect((await errorOf(response)).code).toBe("permission_denied");
      expect(db.calls).toHaveLength(0);
    });

    it("given a tech (no customer.view), when they list customers, then they get no customer and `total` 0 (the database keeps them out; not an error)", async () => {
      const { search, db } = setup([], 0);

      const response = await search({}, "mike");

      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ items: [], nextCursor: null, total: 0 });
      expect(db.calls[0]?.userId).toBe(MIKE);
    });

    it.each([
      ["a `q` of 1 character", { q: "a" }],
      ["a `q` over 100", { q: "a".repeat(101) }],
      ["a cursor the API did not make", { cursor: "not-ours" }],
    ])(
      "given a `q` of 1 character or over 100, or a cursor the API did not make, when listing customers (%s), then 400 `validation_failed`",
      async (_, body) => {
        const { search, db } = setup();

        const response = await search(body);

        expect(response.status).toBe(400);
        expect((await errorOf(response)).code).toBe("validation_failed");
        expect(db.calls).toHaveLength(0);
      },
    );

    it("given no token, when listing customers, then 401 `not_signed_in`", async () => {
      const { search } = setup();

      const response = await search({}, null);

      expect(response.status).toBe(401);
      expect((await errorOf(response)).code).toBe("not_signed_in");
    });

    it("given a caller whose token still lists customer.view, when the database refuses with 42501, then 403 `permission_denied` and the database's message is not shown", async () => {
      const app = createApp({
        logger: createLogger("fatal"),
        errorReporter: createFakeErrorReporter(),
        verifyToken: async () => callers.olive as Caller,
        db: createFakeDb(() => {
          throw dbRefused("secret database words");
        }),
      });

      const response = await app.request("/v1/customers/search", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: "Bearer olive" },
        body: JSON.stringify({ businessId: BUSINESS }),
      });

      const text = await response.text();
      expect(response.status).toBe(403);
      expect((JSON.parse(text) as ApiError).error.code).toBe("permission_denied");
      expect(text).not.toContain("secret database words");
    });
  });

  describe("GET /v1/customers/{customerId}", () => {
    it("given an owner and a customer of their business, when they get the customer, then they get 200 with name, phone, last address, past job count, `spentCents`, `lastJob` and `createdAt` (B502)", async () => {
      const { get, db } = setup();

      const response = await get(MARIA, `?businessId=${BUSINESS}`);

      expect(response.status).toBe(200);
      const body = (await response.json()) as { customer: CustomerCard };
      expect(body.customer).toEqual({
        id: MARIA,
        businessId: BUSINESS,
        phone: "+15551234567",
        name: "Maria Lopez",
        lastAddress: "2100 Ross Ave",
        pastJobCount: 4,
        email: null,
        company: null,
        properties: [],
        spentCents: 22550,
        lastJob: { start: "2026-12-11T16:00:00.123Z", jobType: "Lockout" },
        createdAt: "2026-12-14T19:00:00.123Z",
        emailAddedBy: null,
      });
      expect(db.calls[0]?.text).toContain("customers.by_id(");
      expect(db.calls[0]?.params).toEqual([BUSINESS, MARIA]);
    });

    // Spec: agent-os/specs/2026-12-23-0651-calendar-customers (B502)
    it("given a customer with done jobs, when they are read, then `spentCents` and `lastJob` match the customers list", async () => {
      const { get, search } = setup();

      const card = await get(MARIA, `?businessId=${BUSINESS}`);
      const list = await search({ businessId: BUSINESS });

      expect([card.status, list.status]).toEqual([200, 200]);
      const { customer } = (await card.json()) as { customer: CustomerCard };
      const listed = ((await list.json()) as ListPage).items[0];
      expect(listed).toBeDefined();
      expect({ spentCents: customer.spentCents, lastJob: customer.lastJob }).toEqual({
        spentCents: listed?.spentCents,
        lastJob: listed?.lastJob,
      });
    });

    it("given an erased customer, when the owner gets them, then 404 `not_found`", async () => {
      const db = createFakeDb(() => [{ answer: { outcome: "not_found" } }]);
      const app = createApp({
        logger: createLogger("fatal"),
        errorReporter: createFakeErrorReporter(),
        verifyToken: async () => callers.olive as Caller,
        db,
      });

      const response = await app.request(`/v1/customers/${MARIA}?businessId=${BUSINESS}`, {
        headers: { authorization: "Bearer olive" },
      });

      expect(response.status).toBe(404);
      expect((await errorOf(response)).code).toBe("not_found");
      expect(db.calls[0]?.text).toContain("customers.by_id(");
    });

    it("given a customerId that is not a UUID or no `businessId`, when the owner gets it, then 400 `validation_failed`", async () => {
      const { get, db } = setup();

      const badId = await get("not-a-uuid", `?businessId=${BUSINESS}`);
      const noBusiness = await get(MARIA, "");

      expect(badId.status).toBe(400);
      expect((await errorOf(badId)).code).toBe("validation_failed");
      expect(noBusiness.status).toBe(400);
      expect((await errorOf(noBusiness)).code).toBe("validation_failed");
      expect(db.calls).toHaveLength(0);
    });

    it("given a tech (no customer.view), when they get a customer of their own job, then 403 `permission_denied`", async () => {
      const { get, db } = setup();

      const response = await get(MARIA, `?businessId=${BUSINESS}`, "mike");

      expect(response.status).toBe(403);
      expect((await errorOf(response)).code).toBe("permission_denied");
      expect(db.calls).toHaveLength(0);
    });

    it("given a user of business A, when they get a customer of business B, then 404 `not_found`", async () => {
      const { get, db } = setup();

      const response = await get(MARIA, `?businessId=${BUSINESS}`, "bob");

      expect(response.status).toBe(404);
      expect((await errorOf(response)).code).toBe("not_found");
      expect(db.calls).toHaveLength(0);

      const own = await get(MARIA, `?businessId=${OTHER_BUSINESS}`, "bob");

      expect(own.status).toBe(200);
      expect(db.calls).toHaveLength(1);
    });

    it("given no token, when getting a customer, then 401 `not_signed_in`", async () => {
      const { get } = setup();

      const response = await get(MARIA, `?businessId=${BUSINESS}`, null);

      expect(response.status).toBe(401);
      expect((await errorOf(response)).code).toBe("not_signed_in");
    });

    it("given a caller whose token still lists customer.view, when the database refuses with 42501, then 403 `permission_denied` and the database's message is not shown", async () => {
      const app = createApp({
        logger: createLogger("fatal"),
        errorReporter: createFakeErrorReporter(),
        verifyToken: async () => callers.olive as Caller,
        db: createFakeDb(() => {
          throw dbRefused("secret database words");
        }),
      });

      const response = await app.request(`/v1/customers/${MARIA}?businessId=${BUSINESS}`, {
        headers: { authorization: "Bearer olive" },
      });

      const text = await response.text();
      expect(response.status).toBe(403);
      expect((JSON.parse(text) as ApiError).error.code).toBe("permission_denied");
      expect(text).not.toContain("secret database words");
    });
  });
});

// Spec: agent-os/specs/2026-12-15-1700-customer-email (B124). The email on the customer card.
describe("customer email (B124)", () => {
  const DANA = "0193b6a0-7c00-7000-8000-0000000000e3";
  const danaRow = (email: string | null) => ({
    outcome: "found",
    id: DANA,
    business_id: BUSINESS,
    phone: "+15553334444",
    name: "Dana",
    last_address: "5 Elm St, Austin",
    job_count: 1,
    last_job_amount_cents: null,
    email,
    company: null,
    properties: [],
    spent_cents: 0,
    last_job: null,
    created_at: "2026-12-14T19:00:00.123456+00:00",
    email_added_by: null,
  });

  /** customers.find_by_phone and customers.by_id both answer Dana with this email. */
  function setupWithEmail(email: string | null) {
    const db = createFakeDb(() => [{ answer: danaRow(email) }]);
    const app = createApp({
      logger: createLogger("fatal"),
      errorReporter: createFakeErrorReporter(),
      verifyToken: async (token) => {
        const caller = callers[token];
        if (!caller) throw new Error("unknown test token");
        return caller;
      },
      db,
    });
    const headers = { "content-type": "application/json", authorization: "Bearer olive" };
    const get = () => app.request(`/v1/customers/${DANA}?businessId=${BUSINESS}`, { headers });
    const lookup = () =>
      app.request("/v1/customers/lookup", {
        method: "POST",
        headers,
        body: JSON.stringify({ businessId: BUSINESS, phone: "+15553334444" }),
      });
    return { get, lookup };
  }

  it("Given a customer with a saved email, when the owner opens the customer card (getCustomer), then the answer shows the email", async () => {
    const { get } = setupWithEmail("dana@example.com");

    const response = await get();

    expect(response.status).toBe(200);
    const answer = (await response.json()) as { customer: Record<string, unknown> };
    expect(answer.customer).toMatchObject({ id: DANA, email: "dana@example.com" });
  });

  it("Given a customer with no email, when the owner opens the customer card or looks them up by phone, then email is null", async () => {
    const { get, lookup } = setupWithEmail(null);

    const card = await get();
    const found = await lookup();

    expect([card.status, found.status]).toEqual([200, 200]);
    const cardAnswer = (await card.json()) as { customer: Record<string, unknown> };
    const foundAnswer = (await found.json()) as { customer: Record<string, unknown> };
    expect(cardAnswer.customer).toHaveProperty("email", null);
    expect(foundAnswer.customer).toHaveProperty("email", null);
  });

  it("Given a customer with a saved email, when the owner looks them up by phone, then the answer shows the email", async () => {
    const { lookup } = setupWithEmail("dana@example.com");

    const response = await lookup();

    expect(response.status).toBe(200);
    const answer = (await response.json()) as { customer: Record<string, unknown> };
    expect(answer.customer).toMatchObject({ id: DANA, email: "dana@example.com" });
  });
});
