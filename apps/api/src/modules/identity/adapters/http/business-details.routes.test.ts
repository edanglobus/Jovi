// B179 acceptance for business details. Spec: agent-os/specs/2026-12-19-0200-cheap-reads
import type { ApiError, BusinessDetails } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../../../../app";
import { createFakeDb } from "../../../../platform/db";
import type { Caller } from "../../../../platform/http";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";

const callers: Record<string, Caller> = {
  olive: { userId: OLIVE, businesses: { [BUSINESS]: ["business.manage"] } },
  ann: { userId: ANN, businesses: { [BUSINESS]: ["job.accept"] } },
};

/** A database that answers like identity.business_details and identity.update_business. */
function setup() {
  const state = { name: "Key Pro" };
  const row = () => ({
    id: BUSINESS,
    name: state.name,
    phone: null,
    address: null,
    time_zone: "America/New_York",
    google_place: null,
    settle_up_weekday: 5,
    tech_shares_tax: false,
    trade: null,
    works_alone: null,
  });
  const db = createFakeDb((text, params) => {
    if (text.includes("update_business")) {
      state.name = String(params[1]);
      return [{ answer: { outcome: "updated", business: row() } }];
    }
    return [{ answer: { outcome: "found", business: row() } }];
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
  const read = (token: string, headers: Record<string, string> = {}) =>
    app.request(`/v1/businesses/${BUSINESS}`, {
      headers: { authorization: `Bearer ${token}`, ...headers },
    });
  const rename = (name: string) =>
    app.request(`/v1/businesses/${BUSINESS}`, {
      method: "PATCH",
      headers: { "content-type": "application/json", authorization: "Bearer olive" },
      body: JSON.stringify({ name }),
    });
  return { read, rename, db };
}

describe("GET /v1/businesses/{businessId} revalidates (B179)", () => {
  it("Given an owner who read business details, when they read again with that `ETag`, then the answer is `Cache-Control: no-store` and 304; after the details change it is 200 with a new `ETag`", async () => {
    const { read, rename } = setup();
    const first = await read("olive");
    const etag = first.headers.get("etag") ?? "";

    const same = await read("olive", { "if-none-match": etag });
    await rename("Lock Pro");
    const changed = await read("olive", { "if-none-match": etag });

    expect(first.status).toBe(200);
    expect(etag).toMatch(/^W\/"/);
    expect(first.headers.get("cache-control")).toBe("no-store");
    expect(same.status).toBe(304);
    expect(same.headers.get("etag")).toBe(etag);
    expect(await same.text()).toBe("");
    expect(changed.status).toBe(200);
    expect(changed.headers.get("etag")).toMatch(/^W\/"/);
    expect(changed.headers.get("etag")).not.toBe(etag);
  });

  it("Given `If-None-Match: *`, when an owner reads business details, then the answer is 304", async () => {
    const { read } = setup();

    const res = await read("olive", { "if-none-match": "*" });

    expect(res.status).toBe(304);
  });

  it("Given a tech (no `business.manage`), when they read business details with an owner's `ETag`, then they get the same refusal as without it", async () => {
    const { read, db } = setup();
    const etag = (await read("olive")).headers.get("etag") ?? "";
    db.calls.length = 0;

    const res = await read("ann", { "if-none-match": etag });

    expect(etag).toMatch(/^W\//);
    expect(res.status).toBe(403);
    expect(res.headers.get("etag")).toBeNull();
    expect(((await res.json()) as ApiError).error.code).toBe("permission_denied");
    expect(db.calls).toEqual([]);
  });
});

// B195 acceptance, API side: the settle-up day on business details, through the app with a
// fake database. The weekday lives in identity.businesses (supabase/tests/settle_up_day.sql);
// the API works out `nextOn` in the business time zone from the clock.
// Spec: agent-os/specs/2026-12-21-0630-settle-up-day
//
// Doors the builder must match:
// - identity.business_details($1) and identity.update_business(...) answer the business row with
//   `settle_up_weekday` (0 Sunday to 6 Saturday) next to `time_zone`
// - identity.update_business takes the weekday as $10 (`new_settle_up_weekday`, null: kept)
const DINA = "0193b6a0-7c00-7000-8000-0000000000a3";

// Monday, Dec 21, 2026, 10:00 in New York (EST, UTC-5).
const MONDAY_10_AM = "2026-12-21T15:00:00Z";

const dayCallers: Record<string, Caller> = {
  olive: { userId: OLIVE, businesses: { [BUSINESS]: ["business.manage"] } },
  ann: { userId: ANN, businesses: { [BUSINESS]: ["job.accept", "job.close"] } },
  dina: { userId: DINA, businesses: { [BUSINESS]: ["job.create", "job.assign", "job.view_all"] } },
};

/** A database that answers like identity.business_details and identity.update_business. */
function daySetup(weekday = 5) {
  const state = { weekday };
  const row = () => ({
    id: BUSINESS,
    name: "Key Pro",
    phone: "+12145550100",
    address: null,
    time_zone: "America/New_York",
    google_place: null,
    settle_up_weekday: state.weekday,
    tech_shares_tax: false,
    trade: null,
    works_alone: null,
  });
  const db = createFakeDb((text, params) => {
    if (text.includes("update_business")) {
      const sent = params[9];
      if (typeof sent === "number") state.weekday = sent;
      return [{ answer: { outcome: "updated", business: row() } }];
    }
    return [{ answer: { outcome: "found", business: row() } }];
  });
  const app = createApp({
    logger: createLogger("fatal"),
    errorReporter: createFakeErrorReporter(),
    verifyToken: async (token) => {
      const caller = dayCallers[token];
      if (!caller) throw new Error("unknown test token");
      return caller;
    },
    db,
  });
  const path = `/v1/businesses/${BUSINESS}`;
  const read = (token = "olive") =>
    app.request(path, { headers: { authorization: `Bearer ${token}` } });
  const patch = (body: unknown, token = "olive") =>
    app.request(path, {
      method: "PATCH",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
  const updates = () => db.calls.filter((c) => c.text.includes("update_business"));
  return { read, patch, updates, state };
}

const businessOf = async (response: Response) =>
  ((await response.clone().json()) as { business: BusinessDetails }).business;

describe("settle-up day (B195)", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(MONDAY_10_AM));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe("settle-up day on business details (B195)", () => {
    it('Given a new business, when the owner reads its details, then `settleUp` is `{ weekday: 5, nextOn: "2026-12-25" }`', async () => {
      const { read } = daySetup(5);

      const response = await read();

      expect(response.status).toBe(200);
      expect((await businessOf(response)).settleUp).toEqual({ weekday: 5, nextOn: "2026-12-25" });
    });

    it('Given the day is Monday (1), when the owner reads its details on Monday Dec 21, then `nextOn` is "2026-12-21" (today counts)', async () => {
      const { read } = daySetup(1);

      const response = await read();

      expect((await businessOf(response)).settleUp).toEqual({ weekday: 1, nextOn: "2026-12-21" });
    });

    it('Given the day is Friday and the clock is Friday Dec 25, 23:30 in New York (Dec 26 in UTC), when the owner reads its details, then `nextOn` is "2026-12-25" (the business zone decides, not UTC)', async () => {
      const { read } = daySetup(5);
      vi.setSystemTime(new Date("2026-12-26T04:30:00Z"));

      const response = await read();

      expect((await businessOf(response)).settleUp).toEqual({ weekday: 5, nextOn: "2026-12-25" });
    });

    it('Given the day is Sunday (0) and the clock is Saturday Dec 26, 23:59 in New York, when the owner reads its details, then `nextOn` is "2026-12-27"', async () => {
      const { read } = daySetup(0);
      vi.setSystemTime(new Date("2026-12-27T04:59:00Z"));

      const response = await read();

      expect((await businessOf(response)).settleUp).toEqual({ weekday: 0, nextOn: "2026-12-27" });
    });

    it('Given the owner sends `{ settleUpWeekday: 1 }`, when it saves, then the answer is 200 with the whole business, `settleUp` `{ weekday: 1, nextOn: "2026-12-21" }`, and the other fields unchanged', async () => {
      const { patch, updates } = daySetup(5);

      const response = await patch({ settleUpWeekday: 1 });

      expect(response.status).toBe(200);
      expect(await businessOf(response)).toEqual({
        id: BUSINESS,
        name: "Key Pro",
        phone: "+12145550100",
        address: null,
        timeZone: "America/New_York",
        googlePlace: null,
        settleUp: { weekday: 1, nextOn: "2026-12-21" },
        techSharesTax: false,
      });
      expect(updates()).toHaveLength(1);
      expect(updates()[0]?.params[9]).toBe(1);
    });

    it('Given the owner sends only `settleUpWeekday`, when it saves, then it counts as a field (no "Send at least one field" error)', async () => {
      const { patch } = daySetup(5);

      const response = await patch({ settleUpWeekday: 0 });

      expect(response.status).toBe(200);
      expect((await businessOf(response)).settleUp.weekday).toBe(0);
    });

    it('Given `settleUpWeekday` is 7, -1, 2.5 or "fri", when the owner sends it, then the answer is 400 `validation_failed` and nothing is saved', async () => {
      const { patch, read, updates } = daySetup(5);

      const answers = await Promise.all(
        [7, -1, 2.5, "fri"].map(async (settleUpWeekday) => {
          const response = await patch({ settleUpWeekday });
          return [response.status, ((await response.json()) as ApiError).error.code];
        }),
      );
      const after = await businessOf(await read());

      expect(answers).toEqual([
        [400, "validation_failed"],
        [400, "validation_failed"],
        [400, "validation_failed"],
        [400, "validation_failed"],
      ]);
      expect(updates()).toEqual([]);
      expect(after.settleUp).toEqual({ weekday: 5, nextOn: "2026-12-25" });
    });
  });

  describe("settle-up day permissions (B195)", () => {
    it("Given a tech or dispatcher of business A, when they send `settleUpWeekday`, then they get 403 `permission_denied` and the day is unchanged", async () => {
      const { patch, read, updates } = daySetup(5);

      const tech = await patch({ settleUpWeekday: 1 }, "ann");
      const dispatcher = await patch({ settleUpWeekday: 1 }, "dina");
      const after = await businessOf(await read());

      expect(tech.status).toBe(403);
      expect(((await tech.json()) as ApiError).error.code).toBe("permission_denied");
      expect(dispatcher.status).toBe(403);
      expect(((await dispatcher.json()) as ApiError).error.code).toBe("permission_denied");
      expect(updates()).toEqual([]);
      expect(after.settleUp).toEqual({ weekday: 5, nextOn: "2026-12-25" });
    });
  });
});

// B537 acceptance, API side: `worksAlone` on business details, through the app with a fake database.
// The saving, its audit row and the live right are in business-details.routes.db.test.ts.
// Spec: agent-os/specs/2026-12-23-2030-business-keeps-trade
//
// Doors the builder must match: the business row has `trade` and `works_alone` (null: left out of
// the answer), and identity.update_business takes `new_works_alone` as $11 (null: kept).
describe("works alone (B537)", () => {
  function aloneSetup() {
    const state = { worksAlone: null as unknown };
    const answerOf = (outcome: string) => [
      {
        answer: {
          outcome,
          business: {
            id: BUSINESS,
            name: "Key Pro",
            phone: null,
            address: null,
            time_zone: "America/New_York",
            google_place: null,
            settle_up_weekday: 5,
            tech_shares_tax: false,
            trade: "plumbing",
            works_alone: state.worksAlone,
          },
        },
      },
    ];
    const db = createFakeDb((text, params) => {
      if (!text.includes("update_business")) return answerOf("found");
      state.worksAlone = params[10] ?? state.worksAlone;
      return answerOf("updated");
    });
    const app = createApp({
      logger: createLogger("fatal"),
      errorReporter: createFakeErrorReporter(),
      verifyToken: async (token) => dayCallers[token] as Caller,
      db,
    });
    const send = (method: string, token = "olive", body?: unknown) =>
      app.request(`/v1/businesses/${BUSINESS}`, {
        method,
        headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    return {
      state,
      read: () => send("GET"),
      patch: (body: unknown, token?: string) => send("PATCH", token, body),
      updates: () => db.calls.filter((call) => call.text.includes("update_business")),
    };
  }

  it("Given a new business, when its details are read, then `worksAlone` is left out and the trade is there; given the owner sends true, then the answer and the next read have true; the same with false", async () => {
    const { read, patch } = aloneSetup();

    const fresh = await businessOf(await read());
    const answers = [];
    for (const worksAlone of [true, false]) {
      const saved = await patch({ worksAlone });
      expect(saved.status, await saved.clone().text()).toBe(200);
      answers.push(
        (await businessOf(saved)).worksAlone,
        (await businessOf(await read())).worksAlone,
      );
    }

    expect(fresh.trade).toBe("plumbing");
    expect(fresh).not.toHaveProperty("worksAlone");
    expect(answers).toEqual([true, true, false, false]);
  });

  it("Given `worksAlone` is null or no boolean, when the details are changed, then the answer is 400 `validation_failed` and nothing is saved", async () => {
    const { patch, updates, state } = aloneSetup();

    const answers = [];
    for (const worksAlone of [null, "true", 1]) {
      const response = await patch({ name: "Lock Pro", worksAlone });
      answers.push([response.status, ((await response.json()) as ApiError).error.code]);
    }
    const refused = updates().length;
    await patch({ worksAlone: true });

    expect(answers).toEqual(Array(3).fill([400, "validation_failed"]));
    expect(refused).toBe(0);
    expect(state.worksAlone).toBe(true);
  });

  it("Given a tech or dispatcher of business A (no `business.manage`), when they send `worksAlone`, then they get 403 `permission_denied` and nothing is saved", async () => {
    const { patch, updates, state } = aloneSetup();

    const answers = [];
    for (const token of ["ann", "dina"]) {
      const response = await patch({ worksAlone: true }, token);
      answers.push([response.status, ((await response.json()) as ApiError).error.code]);
    }
    const refused = updates().length;
    await patch({ worksAlone: true });

    expect(answers).toEqual(Array(2).fill([403, "permission_denied"]));
    expect(refused).toBe(0);
    // The same body does save for the owner.
    expect(state.worksAlone).toBe(true);
  });
});
