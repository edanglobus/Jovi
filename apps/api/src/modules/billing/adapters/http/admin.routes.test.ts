// The admin page's routes behind the door, with a fake database (B681). What they answer is in
// admin.routes.db.test.ts. Spec: agent-os/specs/2026-12-25-2350-paid-features/b681.md
import { type ApiError, type PermissionKey, permissionKeys } from "@jovi/shared";
import type { JWTPayload } from "jose";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../../../../app";
import { encodeCursor, encodeCursorValue } from "../../../../platform/cursor";
import { createFakeDb } from "../../../../platform/db";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";
import {
  codeClaims,
  createSignedTokens,
  noCodeClaims,
  type SignedTokens,
} from "../../../../platform/testing";

const ADMIN = "6f1c2a4e-8b3d-4c5e-9f00-0000000000a1";
const PERSON = "6f1c2a4e-8b3d-4c5e-9f00-0000000000b1";
const SESSION = "0193b6a0-7c00-7000-8000-0000000051a1";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const NOW = new Date("2026-12-28T15:00:00Z");
const HOUR = 3_600_000;

const ownerClaims = { businesses: { [BUSINESS]: [...permissionKeys] }, ...codeClaims(NOW) };
const techClaims = {
  businesses: { [BUSINESS]: ["job.accept"] satisfies PermissionKey[] },
  ...codeClaims(NOW),
};

const SEARCH = "/v1/admin/businesses/search";
const CHANGES = "/v1/admin/changes";
const asPlan = { choice: "plan", monthLimit: null, endsAt: null };

/** Every route of part 1, each with an input that is right. */
const routes: { name: string; method: string; path: string; body?: unknown }[] = [
  { name: "searchAdminBusinesses", method: "POST", path: SEARCH, body: {} },
  { name: "getAdminBusiness", method: "GET", path: `/v1/admin/businesses/${BUSINESS}` },
  {
    name: "setBusinessPlan",
    method: "PUT",
    path: `/v1/admin/businesses/${BUSINESS}/plan`,
    body: { plan: "solo", reason: "AB: trial", seen: { plan: "early_access" } },
  },
  {
    name: "setBusinessFeature",
    method: "PUT",
    path: `/v1/admin/businesses/${BUSINESS}/features/texts`,
    body: { ...asPlan, choice: "off", reason: "AB: trial", seen: asPlan },
  },
  { name: "listAdminPlans", method: "GET", path: "/v1/admin/plans" },
  { name: "listAdminChanges", method: "GET", path: CHANGES },
];

const planLines = ["address_search", "emails", "photos", "texts"].map((key) => ({
  key,
  on: false,
  monthLimit: null,
}));
const solo = { name: "Solo", visible: false, priceCents: null, features: planLines };
const running = { paused: false, dayLimit: 1000 };

/** Every route of part 2 (B848), each with an input that is right. */
const part2Routes: typeof routes = [
  {
    name: "setPlan",
    method: "PUT",
    path: "/v1/admin/plans/solo",
    body: { ...solo, reason: "AB: trial", seen: solo },
  },
  { name: "listAdminFeatures", method: "GET", path: "/v1/admin/features" },
  {
    name: "setFeatureSwitch",
    method: "PUT",
    path: "/v1/admin/features/texts",
    body: { ...running, paused: true, reason: "AB: trial", seen: running },
  },
];

let tokens: SignedTokens;
beforeAll(async () => {
  tokens = await createSignedTokens();
});
beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
});
afterEach(() => {
  vi.useRealTimers();
});

function setup() {
  const db: ReturnType<typeof createFakeDb> = createFakeDb((text) =>
    text.includes("is_admin") ? [{ is_admin: db.calls.at(-1)?.userId === ADMIN }] : [],
  );
  const app = createApp({
    logger: createLogger("fatal"),
    errorReporter: createFakeErrorReporter(),
    verifyToken: tokens.verifyToken,
    db,
  });
  /** `userId` null: not logged in. */
  const call = async (
    userId: string | null,
    claims: JWTPayload,
    { method, path, body }: { method: string; path: string; body?: unknown },
  ) => {
    const headers: Record<string, string> = { "content-type": "application/json" };
    if (userId) {
      const bearer = await tokens.sign(userId, { session_id: SESSION, ...claims });
      headers.authorization = `Bearer ${bearer}`;
    }
    const response = await app.request(path, {
      method,
      headers,
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const answer = (await response.json()) as Partial<ApiError>;
    return `${response.status} ${answer.error?.code}`;
  };
  /** How often an admin function of the database was asked. */
  const reads = () => db.calls.filter(({ text }) => text.includes("billing.admin_")).length;
  return { call, reads };
}

const callAll = (
  call: ReturnType<typeof setup>["call"],
  userId: string | null,
  claims = {},
  asked = routes,
) => Promise.all(asked.map(async (route) => `${route.name} ${await call(userId, claims, route)}`));
const allAnswer = (answer: string, asked = routes) => asked.map(({ name }) => `${name} ${answer}`);

/** Proves each route is there: with no route every path is refused too, and that proves nothing. */
async function expectAdminReachesEach(asked = routes) {
  const reached = await Promise.all(
    asked.map(async (route) => {
      const { call, reads } = setup();
      await call(ADMIN, codeClaims(NOW), route);
      return `${route.name} ${reads() > 0 ? "reads" : "not there"}`;
    }),
  );
  expect(reached, "an admin with a code reaches the database").toEqual(allAnswer("reads", asked));
}

describe("the admin routes of billing: permissions (B681)", () => {
  it("Given an owner, a tech, or no log in, when any admin route is called, then the answer is 404 (401 with no log in)", async () => {
    await expectAdminReachesEach();
    const { call, reads } = setup();

    const owner = await callAll(call, PERSON, ownerClaims);
    const tech = await callAll(call, PERSON, techClaims);
    const nobody = await callAll(call, null);

    expect(owner).toEqual(allAnswer("404 not_found"));
    expect(tech).toEqual(allAnswer("404 not_found"));
    expect(nobody.every((answer) => answer.includes(" 401 "))).toBe(true);
    expect(reads()).toBe(0);
  });

  it("Given an admin with no 2-step code, or one older than 12 hours, when an admin route is called, then it is 403 `second_step_needed` and nothing is read", async () => {
    await expectAdminReachesEach();
    const { call, reads } = setup();

    const none = await callAll(call, ADMIN, noCodeClaims());
    const old = await callAll(call, ADMIN, codeClaims(new Date(NOW.getTime() - 12 * HOUR - 1000)));

    expect(none).toEqual(allAnswer("403 second_step_needed"));
    expect(old).toEqual(allAnswer("403 second_step_needed"));
    expect(reads()).toBe(0);
  });
});

describe("the admin routes of billing: permissions (B848)", () => {
  it("Given an owner, a tech, or no log in, when a route of part 2 is called, then the answer is 404 (401 with no log in); an admin with no fresh code gets 403 `second_step_needed`", async () => {
    await expectAdminReachesEach(part2Routes);
    const { call, reads } = setup();
    const old = codeClaims(new Date(NOW.getTime() - 12 * HOUR - 1000));

    const owner = await callAll(call, PERSON, ownerClaims, part2Routes);
    const tech = await callAll(call, PERSON, techClaims, part2Routes);
    const nobody = await callAll(call, null, {}, part2Routes);
    const noCode = await callAll(call, ADMIN, noCodeClaims(), part2Routes);
    const oldCode = await callAll(call, ADMIN, old, part2Routes);

    expect(owner).toEqual(allAnswer("404 not_found", part2Routes));
    expect(tech).toEqual(allAnswer("404 not_found", part2Routes));
    expect(nobody.every((answer) => answer.includes(" 401 "))).toBe(true);
    expect(noCode).toEqual(allAnswer("403 second_step_needed", part2Routes));
    expect(oldCode).toEqual(allAnswer("403 second_step_needed", part2Routes));
    expect(reads()).toBe(0);
  });
});

describe("the admin routes of billing: pages (B681)", () => {
  const search = (cursor: string) => ({ method: "POST", path: SEARCH, body: { cursor } });
  const changes = (cursor: string) => ({
    method: "GET",
    path: `${CHANGES}?cursor=${encodeURIComponent(cursor)}`,
  });

  it("Given a cursor we did not make, when a page is asked, then 400 `validation_failed`", async () => {
    const { call, reads } = setup();
    const forged = [
      search("nonsense"),
      search(encodeCursorValue([-1, BUSINESS])),
      search(encodeCursorValue([1.5, BUSINESS])),
      search(encodeCursorValue([40_000, "no-id"])),
      search(encodeCursor(NOW.toISOString(), BUSINESS)),
      changes("nonsense"),
      changes(encodeCursor("0000-01-01T00:00:00Z", BUSINESS)),
      changes(encodeCursorValue([40_000, BUSINESS])),
    ];

    const answers = await Promise.all(forged.map((route) => call(ADMIN, codeClaims(NOW), route)));

    expect(answers).toEqual(forged.map(() => "400 validation_failed"));
    expect(reads()).toBe(0);
  });
});

describe("the admin routes of billing: times (B681)", () => {
  it("Given a time Postgres can't read, when it is sent as what the admin saw or as the new end, then 400 `validation_failed` and nothing is read", async () => {
    const { call, reads } = setup();
    const send = (change: object) =>
      call(ADMIN, codeClaims(NOW), {
        method: "PUT",
        path: `/v1/admin/businesses/${BUSINESS}/features/texts`,
        body: { ...asPlan, choice: "off", reason: "AB: trial", seen: asPlan, ...change },
      });
    const endsAt = "0000-01-01T00:00:00Z";

    const answers = [await send({ seen: { ...asPlan, endsAt } }), await send({ endsAt })];

    expect(answers).toEqual(["400 validation_failed", "400 validation_failed"]);
    expect(reads()).toBe(0);
  });

  it("Given a number Postgres can't hold, when it is sent as what the admin saw, then 400 `validation_failed` and nothing is read", async () => {
    const { call, reads } = setup();
    const seen = { choice: "on", monthLimit: 2_147_483_648, endsAt: null };

    const answer = await call(ADMIN, codeClaims(NOW), {
      method: "PUT",
      path: `/v1/admin/businesses/${BUSINESS}/features/texts`,
      body: { ...asPlan, choice: "off", reason: "AB: trial", seen },
    });

    expect(answer).toBe("400 validation_failed");
    expect(reads()).toBe(0);
  });
});
