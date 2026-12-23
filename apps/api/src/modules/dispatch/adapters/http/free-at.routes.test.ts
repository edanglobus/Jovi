// Spec: agent-os/specs/2026-12-23-2115-who-is-free-later (acceptance (a)): the route on a fake database.
// Who is free lives in dispatch.techs_free_at (supabase/tests/techs_free_at.sql). It answers an array of
// { tech_id, is_free, free_until, takes_offers }.
import type { ApiError } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "../../../../app";
import { createFakeDb } from "../../../../platform/db";
import type { Caller } from "../../../../platform/http";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const DAN = "0193b6a0-7c00-7000-8000-0000000000a3";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OTHER_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000b";
const START = "2031-01-06T19:30:00.000Z";

const callers: Record<string, Caller> = {
  olive: { userId: OLIVE, businesses: { [BUSINESS]: ["job.assign", "job.view_all"] } },
  ann: { userId: ANN, businesses: { [BUSINESS]: ["job.accept", "job.view_all"] } },
};

// As Postgres writes it in jsonb, and with more than the route may tell.
const saved = [
  {
    tech_id: ANN,
    is_free: true,
    free_until: "2031-01-06T22:15:00+00:00",
    takes_offers: true,
    name: "Ann Lee",
    phone: "+15551112222",
    clash_job_ids: [],
  },
  { tech_id: DAN, is_free: false, free_until: null, takes_offers: null, name: "Dan Poe" },
];

function setup() {
  const db = createFakeDb((text) => (text.includes("techs_free_at") ? [{ answer: saved }] : []));
  const app = createApp({
    logger: createLogger("error", {}, () => undefined),
    errorReporter: createFakeErrorReporter(),
    verifyToken: async (token) => {
      const found = callers[token];
      if (!found) throw new Error("unknown test token");
      return found;
    },
    db,
  });
  const ask = (token: string | null, query: Record<string, string> = {}) => {
    const asked = { businessId: BUSINESS, start: START, minutes: "60", ...query };
    return app.request(`/v1/free-techs?${new URLSearchParams(asked)}`, {
      headers: token ? { authorization: `Bearer ${token}` } : {},
    });
  };
  return { app, ask, db };
}

const codeOf = async (response: Response) => ((await response.json()) as ApiError).error.code;

describe("GET /v1/free-techs", () => {
  it("Given an owner, a time and a length, then the API answers 200 with only `techId`, `isFree`, `freeUntil` and `takesOffers`", async () => {
    const { ask, db } = setup();

    const response = await ask("olive");

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      techs: [
        { techId: ANN, isFree: true, freeUntil: "2031-01-06T22:15:00.000Z", takesOffers: true },
        { techId: DAN, isFree: false, freeUntil: null, takesOffers: null },
      ],
    });
    expect(db.calls).toHaveLength(1);
    expect(db.calls[0]).toMatchObject({ userId: OLIVE, params: [BUSINESS, START, 60] });
  });

  it.each([
    ["minutes 4", { minutes: "4" }],
    ["minutes 1441", { minutes: "1441" }],
    ["minutes 60.5", { minutes: "60.5" }],
    ["no minutes", { minutes: null }],
    ["a start in words", { start: "tomorrow" }],
    ["a start with no zone", { start: "2031-01-06T14:30:00" }],
    ["a start with an offset", { start: "2031-01-06T14:30:00-05:00" }],
    ["a start in year 0000", { start: "0000-01-01T00:00:00Z" }],
    ["no start", { start: null }],
  ] as [string, Record<string, string | null>][])(
    "Given `minutes` 4, 1441, 60.5 or left out, or a `start` that is not a UTC time or is in year 0000, then 400 `validation_failed` (%s)",
    async (_, wrong) => {
      const { app, db } = setup();
      const query = Object.entries({
        businessId: BUSINESS,
        start: START,
        minutes: "60",
        ...wrong,
      }).filter((pair): pair is [string, string] => pair[1] !== null);

      const response = await app.request(`/v1/free-techs?${new URLSearchParams(query)}`, {
        headers: { authorization: "Bearer olive" },
      });

      expect(response.status).toBe(400);
      expect(await codeOf(response)).toBe("validation_failed");
      expect(db.calls).toEqual([]);
    },
  );
});

describe("GET /v1/free-techs (Permissions)", () => {
  it("Given a tech without `job.assign`, then 403 `permission_denied`; not signed in, then 401", async () => {
    const { ask, db } = setup();

    const tech = await ask("ann");
    const nobody = await ask(null);

    expect([tech.status, nobody.status]).toEqual([403, 401]);
    expect(await codeOf(tech)).toBe("permission_denied");
    expect(db.calls).toEqual([]);
  });

  it("Given an owner of business A, when they ask for business B, then 404 `not_found`", async () => {
    const { ask, db } = setup();

    const own = await ask("olive");
    const other = await ask("olive", { businessId: OTHER_BUSINESS });

    // Their own answers, so the 404 is about the business and not a missing route.
    expect([own.status, other.status]).toEqual([200, 404]);
    expect(await codeOf(other)).toBe("not_found");
    expect(db.calls).toHaveLength(1);
  });
});
