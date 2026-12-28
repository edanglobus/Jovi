// Spec: agent-os/specs/2026-12-15-1025-search-extras (B153). Saved filter sets: the caller's own
// records in one business. The real replace, cap and own-rows rules live in jobs.save_filters
// and the RLS of jobs.saved_filters (supabase/tests/saved_filters.sql); the fake below keeps the
// same rules so these tests check the route: input, access, the call and the answer.
//
// Database doors the builder must match (called as the caller, one jsonb `answer` column):
//   select jobs.list_saved_filters($1) as answer          $1 business uuid
//     -> { outcome: "ok", saved_filters: [{ id, business_id, name, filters, updated_at }] }
//        (the caller's own live sets, last changed first) | { outcome: "not_found" }
//   select jobs.save_filters($1, $2, $3::text::jsonb) as answer $1 business uuid, $2 name, $3 filters
//     -> { outcome: "ok", saved_filter: { id, business_id, name, filters, updated_at } }
//        | { outcome: "not_found" } | { outcome: "too_many" }
import type { ApiError, SavedFilter } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "../../../../app";
import type { Db, Query } from "../../../../platform/db";
import type { Caller } from "../../../../platform/http";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const DANI = "0193b6a0-7c00-7000-8000-0000000000a1";
const MIKE = "0193b6a0-7c00-7000-8000-0000000000a2";
const BOB = "0193b6a0-7c00-7000-8000-0000000000b0";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OTHER_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000b";

const callers: Record<string, Caller> = {
  olive: {
    userId: OLIVE,
    businesses: { [BUSINESS]: ["job.view_all"], [OTHER_BUSINESS]: ["job.accept"] },
  },
  dani: { userId: DANI, businesses: { [BUSINESS]: ["job.accept"] } },
  mike: { userId: MIKE, businesses: { [BUSINESS]: ["job.accept"] } },
  bob: { userId: BOB, businesses: { [OTHER_BUSINESS]: ["job.view_all"] } },
};

interface Row {
  id: string;
  business_id: string;
  user_id: string;
  name: string;
  filters: unknown;
  updated_at: string;
}

/**
 * A small database for jobs.saved_filters with the rules of the migration: own rows only, the
 * same name (any case) replaces, a 21st new name is refused, a disabled member is not found.
 */
function createSavedFiltersDb(disabled: Array<[string, string]> = []) {
  const rows: Row[] = [];
  const texts: string[] = [];
  let clock = Date.parse("2026-12-15T10:00:00.000Z");
  let ids = 0;
  const isMember = (userId: string, business: string) =>
    Object.values(callers).some((c) => c.userId === userId && business in c.businesses) &&
    !disabled.some(([u, b]) => u === userId && b === business);
  const own = (userId: string, business: string) =>
    rows.filter((r) => r.user_id === userId && r.business_id === business);
  const shown = ({ user_id: _, ...rest }: Row) => rest;

  const answer = (userId: string, text: string, params: readonly unknown[]): unknown => {
    const [business, name, filters] = params as [string, string, unknown];
    if (!isMember(userId, business)) return { outcome: "not_found" };
    if (text.includes("jobs.list_saved_filters")) {
      const list = own(userId, business).sort((a, b) => b.updated_at.localeCompare(a.updated_at));
      return { outcome: "ok", saved_filters: list.map(shown) };
    }
    if (text.includes("jobs.save_filters")) {
      const parsed = typeof filters === "string" ? JSON.parse(filters) : filters;
      clock += 60_000;
      const at = new Date(clock).toISOString().replace("Z", "123+00:00");
      const same = own(userId, business).find((r) => r.name.toLowerCase() === name.toLowerCase());
      if (same) {
        Object.assign(same, { name, filters: parsed, updated_at: at });
        return { outcome: "ok", saved_filter: shown(same) };
      }
      if (own(userId, business).length >= 20) return { outcome: "too_many" };
      ids += 1;
      const row: Row = {
        id: `0193b6a0-7c00-7000-8000-0000000003${String(ids).padStart(2, "0")}`,
        business_id: business,
        user_id: userId,
        name,
        filters: parsed,
        updated_at: at,
      };
      rows.push(row);
      return { outcome: "ok", saved_filter: shown(row) };
    }
    throw new Error(`unexpected query: ${text}`);
  };

  const db: Db = {
    asCaller: async (userId, work) =>
      work((async (text: string, params: readonly unknown[] = []) => {
        texts.push(text);
        return [{ answer: answer(userId, text, params) }];
      }) as Query),
    asSystem: async () => {
      throw new Error("saved filters never run as the system");
    },
    close: async () => undefined,
  };
  return { db, rows, texts };
}

function setup(disabled: Array<[string, string]> = []) {
  const store = createSavedFiltersDb(disabled);
  const app = createApp({
    logger: createLogger("fatal"),
    errorReporter: createFakeErrorReporter(),
    verifyToken: async (token) => {
      const found = callers[token];
      if (!found) throw new Error("unknown test token");
      return found;
    },
    db: store.db,
  });
  const headers = (token: string | null) =>
    token ? { authorization: `Bearer ${token}` } : ({} as Record<string, string>);
  const list = (businessId = BUSINESS, token: string | null = "olive") =>
    app.request(`/v1/saved-filters?businessId=${businessId}`, { headers: headers(token) });
  const save = (body: unknown, token: string | null = "olive") =>
    app.request("/v1/saved-filters", {
      method: "POST",
      headers: { "content-type": "application/json", ...headers(token) },
      body: JSON.stringify(body),
    });
  return { list, save, store };
}

const errorOf = async (response: Response) => ((await response.json()) as ApiError).error;
const listed = async (response: Response) =>
  ((await response.json()) as { savedFilters: SavedFilter[] }).savedFilters;
const saved = async (response: Response) =>
  ((await response.json()) as { savedFilter: SavedFilter }).savedFilter;

const daniCash = {
  businessId: BUSINESS,
  name: "Dani · cash",
  filters: { techIds: [DANI], paymentMethods: ["cash"] },
};

describe("saved filters (B153)", () => {
  it("given a member with no saved sets, when they save “Dani · cash” with a tech and cash, then they get 200 with the set, and listing answers it", async () => {
    const { list, save } = setup();

    const response = await save(daniCash);

    expect(response.status).toBe(200);
    const set = await saved(response);
    expect(set).toEqual({
      id: expect.any(String),
      businessId: BUSINESS,
      name: "Dani · cash",
      filters: { techIds: [DANI], paymentMethods: ["cash"] },
      updatedAt: "2026-12-15T10:01:00.000Z",
    });
    const all = await list();
    expect(all.status).toBe(200);
    expect(await listed(all)).toEqual([set]);
  });

  it("given a saved set “Dani · cash”, when the same person saves “dani · CASH” with other filters, then the one set is replaced (same id, new filters and `updatedAt`), not added", async () => {
    const { list, save } = setup();
    const first = await saved(await save(daniCash));

    const response = await save({
      businessId: BUSINESS,
      name: "dani · CASH",
      filters: { techIds: [DANI], paymentMethods: ["cash"], date: "this_month" },
    });

    expect(response.status).toBe(200);
    const second = await saved(response);
    expect(second.id).toBe(first.id);
    expect(second.filters).toEqual({
      techIds: [DANI],
      paymentMethods: ["cash"],
      date: "this_month",
    });
    expect(second.updatedAt > first.updatedAt).toBe(true);
    expect(await listed(await list())).toEqual([second]);
  });

  it("given a saved set, when the same save is sent again, then the answer is the same set", async () => {
    const { list, save } = setup();
    const first = await saved(await save(daniCash));

    const again = await save(daniCash);

    expect(again.status).toBe(200);
    const second = await saved(again);
    expect({ ...second, updatedAt: first.updatedAt }).toEqual(first);
    expect(await listed(await list())).toHaveLength(1);
  });

  it("given three saved sets, when they are listed, then the last changed comes first", async () => {
    const { list, save } = setup();
    await save({ businessId: BUSINESS, name: "Cash", filters: { paymentMethods: ["cash"] } });
    await save({ businessId: BUSINESS, name: "Done", filters: { statuses: ["done"] } });
    await save({ businessId: BUSINESS, name: "This week", filters: { date: "this_week" } });
    await save({ businessId: BUSINESS, name: "cash", filters: { paymentMethods: ["card"] } });

    const response = await list();

    expect((await listed(response)).map((s) => s.name)).toEqual(["cash", "This week", "Done"]);
  });

  it("given 20 saved sets, when a 21st new name is saved, then 422 `too_many_saved_filters` and nothing is saved; saving one of the 20 names again still works", async () => {
    const { list, save } = setup();
    for (let n = 1; n <= 20; n += 1) {
      await save({ businessId: BUSINESS, name: `Set ${n}`, filters: { statuses: ["done"] } });
    }

    const response = await save({
      businessId: BUSINESS,
      name: "Set 21",
      filters: { statuses: ["done"] },
    });

    expect(response.status).toBe(422);
    expect((await errorOf(response)).code).toBe("too_many_saved_filters");
    const all = await listed(await list());
    expect(all).toHaveLength(20);
    expect(all.map((s) => s.name)).not.toContain("Set 21");
    const again = await save({
      businessId: BUSINESS,
      name: "Set 7",
      filters: { statuses: ["new"] },
    });
    expect(again.status).toBe(200);
    expect((await saved(again)).filters).toEqual({ statuses: ["new"] });
  });

  it("given a save with no filter picked, when it is sent, then 400 `validation_failed`", async () => {
    const { save, store } = setup();

    const response = await save({ businessId: BUSINESS, name: "Nothing", filters: {} });

    expect(response.status).toBe(400);
    expect((await errorOf(response)).code).toBe("validation_failed");
    expect(store.texts).toHaveLength(0);
  });

  it.each([
    ["an empty name", { ...daniCash, name: "   " }],
    ["a 61-character name", { ...daniCash, name: "a".repeat(61) }],
    ["a date range not in the list", { ...daniCash, filters: { date: "last_year" } }],
  ])(
    "given a save with an empty or 61-character name, or a date range not in the list, when it is sent (%s), then 400 `validation_failed`",
    async (_, body) => {
      const { save, store } = setup();

      const response = await save(body);

      expect(response.status).toBe(400);
      expect((await errorOf(response)).code).toBe("validation_failed");
      expect(store.texts).toHaveLength(0);
    },
  );

  it("given a saved “this_week” set, when it is listed, then the date stays “this_week” (no fixed dates are stored)", async () => {
    const { list, save, store } = setup();
    await save({ businessId: BUSINESS, name: "This week", filters: { date: "this_week" } });

    const response = await list();

    expect((await listed(response))[0]?.filters).toEqual({ date: "this_week" });
    expect(store.rows[0]?.filters).toEqual({ date: "this_week" });
  });
});

describe("saved filters permissions (B153)", () => {
  it("given no token, when listing or saving, then 401 `not_signed_in`", async () => {
    const { list, save } = setup();

    const listing = await list(BUSINESS, null);
    const saving = await save(daniCash, null);

    expect(listing.status).toBe(401);
    expect((await errorOf(listing)).code).toBe("not_signed_in");
    expect(saving.status).toBe(401);
    expect((await errorOf(saving)).code).toBe("not_signed_in");
  });

  it("given a user of business A, when they list or save with `businessId` of business B, then 404 `not_found`", async () => {
    const { list, save, store } = setup();

    const listing = await list(BUSINESS, "bob");
    const saving = await save(daniCash, "bob");

    expect(listing.status).toBe(404);
    expect((await errorOf(listing)).code).toBe("not_found");
    expect(saving.status).toBe(404);
    expect((await errorOf(saving)).code).toBe("not_found");
    expect(store.texts).toHaveLength(0);
  });

  it("given two members of one business with saved sets, when each lists, then each gets only their own sets", async () => {
    const { list, save } = setup();
    await save({ ...daniCash, name: "Olive's" }, "olive");
    await save({ ...daniCash, name: "Mike's" }, "mike");

    const olives = await listed(await list(BUSINESS, "olive"));
    const mikes = await listed(await list(BUSINESS, "mike"));

    expect(olives.map((s) => s.name)).toEqual(["Olive's"]);
    expect(mikes.map((s) => s.name)).toEqual(["Mike's"]);
  });

  it("given a person with sets in businesses A and B, when they list A, then only A's sets come back", async () => {
    const { list, save } = setup();
    await save({ ...daniCash, name: "In A" });
    await save({
      businessId: OTHER_BUSINESS,
      name: "In B",
      filters: { paymentMethods: ["card"] },
    });

    const response = await list(BUSINESS);

    const all = await listed(response);
    expect(all.map((s) => s.name)).toEqual(["In A"]);
    expect(all.every((s) => s.businessId === BUSINESS)).toBe(true);
  });

  it("given a tech, when they save a set, then it works (every member may save)", async () => {
    const { list, save } = setup();

    const response = await save(daniCash, "dani");

    expect(response.status).toBe(200);
    expect(await listed(await list(BUSINESS, "dani"))).toHaveLength(1);
  });

  it("given a person disabled in a business, when they list or save there, then 404 `not_found`", async () => {
    const { list, save, store } = setup([[MIKE, BUSINESS]]);

    const listing = await list(BUSINESS, "mike");
    const saving = await save(daniCash, "mike");

    expect(listing.status).toBe(404);
    expect((await errorOf(listing)).code).toBe("not_found");
    expect(saving.status).toBe(404);
    expect((await errorOf(saving)).code).toBe("not_found");
    expect(store.rows).toHaveLength(0);
  });
});
