// Spec: agent-os/specs/2027-01-02-0010-customer-filters (B1002): input, rights and answers of the routes. Who fits
// which filter is the database's (supabase/tests/customer_filters.sql).
import type { ApiError, CustomerSearchPage } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "../../../../app";
import { createFakeDb } from "../../../../platform/db";
import type { Caller } from "../../../../platform/http";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OTHER = "0193b6a0-7c00-7000-8000-00000000000b";
const REKEY = "0193b6a0-7c00-7000-8000-0000000000c1";
const CARLA = "0193b6a0-7c00-7000-8000-0000000000e1";
const callers: Record<string, Caller> = {
  olive: { userId: OLIVE, businesses: { [BUSINESS]: ["customer.view"] } },
  mike: { userId: CARLA, businesses: { [BUSINESS]: ["job.accept"] } },
};

const row = (at: string) => ({
  id: CARLA,
  business_id: BUSINESS,
  name: "Carla",
  company: null,
  phone: "+15551234567",
  past_job_count: 2,
  spent_cents: 100,
  owes_cents: 2200,
  last_address: null,
  last_job: null,
  at,
});

function setup(answer: unknown = { items: [], total: 0 }) {
  const db = createFakeDb(() => [{ answer }]);
  const app = createApp({
    logger: createLogger("fatal"),
    errorReporter: createFakeErrorReporter(),
    verifyToken: async (token) => callers[token] as Caller,
    db,
  });
  const call = (path: string, body?: unknown, token = "olive") =>
    app.request(`/v1/customers/${path}`, {
      method: body === undefined ? "GET" : "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      ...(body !== undefined && { body: JSON.stringify(body) }),
    });
  return { db, call };
}
const codeOf = async (response: Response) => ((await response.json()) as ApiError).error.code;

describe("the list with filters", () => {
  it("Given filters and an order, then the database gets them as it names them, and only what was asked", async () => {
    const { db, call } = setup({ items: [row("3")], total: 1 });

    const response = await call("search", {
      order: "jobs",
      filters: {
        standing: ["not_paid"],
        lastJob: { from: "2026-05-01" },
        jobCount: { from: 2 },
        paidCents: { from: 30000, to: 300000 },
        jobTypeIds: [REKEY],
        cities: ["Summit"],
      },
    });

    expect(response.status).toBe(200);
    expect(((await response.json()) as CustomerSearchPage).items[0]?.owesCents).toBe(2200);
    expect(db.calls[0]?.params[6]).toBe("jobs");
    expect(JSON.parse(db.calls[0]?.params[7] as string)).toEqual({
      standing: ["not_paid"],
      last_job: { from: "2026-05-01" },
      job_count: { from: 2 },
      paid_cents: { from: 30000, to: 300000 },
      job_type_ids: [REKEY],
      cities: ["Summit"],
    });
  });

  it.each([
    ["from above to", { paidCents: { from: 2, to: 1 } }],
    ["days the wrong way round", { lastJob: { from: "2026-05-02", to: "2026-05-01" } }],
    ["no end at all", { jobCount: {} }],
    ["an empty list", { cities: [] }],
    ["a part it does not know", { city: "Summit" }],
  ])("Given %s, then 400 and nothing is read", async (_, filters) => {
    const { db, call } = setup();

    const response = await call("search", { filters });

    expect([response.status, await codeOf(response)]).toEqual([400, "validation_failed"]);
    expect(db.calls).toEqual([]);
  });

  it.each([
    ["name", "carla", "paid"],
    ["paid", "-100", "last_job"],
    ["last_job", "2026-12-14T19:00:00.123456+00:00", "jobs"],
    // The same kind of place: only the sort's name tells them apart.
    ["paid", "-100", "jobs"],
    ["last_job", "2026-12-14T19:00:00.123456+00:00", undefined],
    ["last_job_oldest", "-100", "name"],
  ])(
    "Given the order %s, then its cursor reads the next page, and with another order it is 400",
    async (order, at, other) => {
      const { db, call } = setup({ items: [row(at), row(at)], total: 2 });
      const first = (await (
        await call("search", { order, limit: 1 })
      ).json()) as CustomerSearchPage;

      const next = await call("search", { order, limit: 1, cursor: first.nextCursor });
      const wrong = await call("search", { order: other, limit: 1, cursor: first.nextCursor });

      expect(next.status).toBe(200);
      expect(db.calls[1]?.params.slice(3, 5)).toEqual([at, CARLA]);
      expect([wrong.status, await codeOf(wrong)]).toEqual([400, "validation_failed"]);
      expect(db.calls).toHaveLength(2);
    },
  );
});

it("Given a made-up cursor with a character Postgres can't hold, then 400 and nothing is read", async () => {
  const { db, call } = setup();
  const cursor = Buffer.from(JSON.stringify(["name", "a\u0000", CARLA])).toString("base64url");

  const response = await call("search", { order: "name", cursor });

  expect(response.status).toBe(400);
  expect(db.calls).toEqual([]);
});

describe("the choices and the kept mixes", () => {
  const SAVED = {
    id: REKEY,
    business_id: BUSINESS,
    name: "Good",
    filters: { filters: { jobCount: { from: 2 } }, order: "paid" },
    updated_at: "2027-01-02T00:00:00.123456+00:00",
  };
  const good = { name: "Good", filters: { jobCount: { from: 2 } }, order: "paid" };

  it("Given the choices, then the types, cities and techs as the database says them", async () => {
    const rekey = { id: REKEY, name: "Rekey" };
    const { db, call } = setup({ job_types: [rekey], cities: ["Summit"], techs: [] });

    const response = await call("filter-choices");

    expect(await response.json()).toEqual({ jobTypes: [rekey], cities: ["Summit"], techs: [] });
    expect(db.calls[0]).toMatchObject({ userId: OLIVE, params: [null] });
  });

  it("Given a mix is kept, then it is saved with its order and answered, and the list says it again", async () => {
    const answer = {
      ...good,
      id: REKEY,
      businessId: BUSINESS,
      updatedAt: "2027-01-02T00:00:00.123Z",
    };
    const save = setup({ outcome: "ok", saved_filter: SAVED });
    const list = setup({ outcome: "ok", saved_filters: [SAVED] });

    const saved = await save.call("saved-filters", { businessId: BUSINESS, ...good });
    const listed = await list.call(`saved-filters?businessId=${BUSINESS}`);

    expect(await saved.json()).toEqual({ savedFilter: answer });
    expect(JSON.parse(save.db.calls[0]?.params[2] as string)).toEqual(SAVED.filters);
    expect(await listed.json()).toEqual({ savedFilters: [answer] });
  });

  it("Given 20 kept mixes, then 422; given access was turned off since, then 404", async () => {
    const full = await setup({ outcome: "too_many" }).call("saved-filters", {
      businessId: BUSINESS,
      ...good,
    });
    const gone = setup({ outcome: "not_found" });

    expect([full.status, await codeOf(full)]).toEqual([422, "too_many_saved_filters"]);
    expect((await gone.call(`saved-filters?businessId=${BUSINESS}`)).status).toBe(404);
    expect((await gone.call("saved-filters", { businessId: BUSINESS, ...good })).status).toBe(404);
  });

  it("Given no `customer.view`, then 403 on each route; given another business, then 404", async () => {
    const { db, call } = setup();
    const ask = async (businessId: string, token: string) =>
      (
        await Promise.all([
          call(`filter-choices?businessId=${businessId}`, undefined, token),
          call(`saved-filters?businessId=${businessId}`, undefined, token),
          call("saved-filters", { businessId, ...good }, token),
        ])
      ).map(({ status }) => status);

    expect(await ask(BUSINESS, "mike")).toEqual([403, 403, 403]);
    expect(await ask(OTHER, "olive")).toEqual([404, 404, 404]);
    expect(db.calls).toEqual([]);
  });
});
