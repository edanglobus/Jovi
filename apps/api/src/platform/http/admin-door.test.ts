// The admin door: an admin's row, then a 2-step code at most 12 hours old (B680, ADR 0025).
// Spec: agent-os/specs/2026-12-26-2140-admin-door
// Through the whole app with signed tokens. The database's own check: supabase/tests/admin_door.sql.
import { type ApiError, apiRoutes, type PermissionKey, permissionKeys } from "@jovi/shared";
import type { JWTPayload } from "jose";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../../app";
import { createFakeDb, type Db, dbRefused } from "../db";
import { createLogger } from "../logger";
import { createFakeErrorReporter } from "../monitoring";
import { codeClaims, createSignedTokens, noCodeClaims, type SignedTokens } from "../testing";

const ADMIN = "6f1c2a4e-8b3d-4c5e-9f00-0000000000a1";
const PERSON = "6f1c2a4e-8b3d-4c5e-9f00-0000000000b1";
const SESSION = "0193b6a0-7c00-7000-8000-0000000051a1";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const DOOR = "/v1/admin/door";
const NOW = new Date("2026-12-28T15:00:00Z");
const HOUR = 3_600_000;
const CODE_UNTIL = "2026-12-29T03:00:00.000Z";

const owner = { businesses: { [BUSINESS]: [...permissionKeys] } };
const tech = { businesses: { [BUSINESS]: ["job.accept"] satisfies PermissionKey[] } };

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

/** The column a query names its answer with, whatever the name is. */
const answerOf = (text: string, name: string, value: unknown) => [
  { [text.match(new RegExp(`${name}\\([^)]*\\)(?:::\\w+)?\\s+as\\s+(\\w+)`))?.[1] ?? name]: value },
];

/** A database with one admin, whose `check_admin` says yes unless `refuse` names a refusal. */
function databaseWithAdmin(refuse?: string) {
  const db: ReturnType<typeof createFakeDb> = createFakeDb((text) => {
    if (text.includes("is_admin"))
      return answerOf(text, "is_admin", db.calls.at(-1)?.userId === ADMIN);
    if (!text.includes("check_admin")) return [];
    if (refuse) throw dbRefused(refuse);
    // Postgres gives a Date, or its text when the query casts it.
    const until = new Date(CODE_UNTIL);
    return answerOf(text, "check_admin", text.includes("::text") ? CODE_UNTIL : until);
  });
  return db;
}

function setup(db: Db = databaseWithAdmin()) {
  const app = createApp({
    logger: createLogger("fatal"),
    errorReporter: createFakeErrorReporter(),
    verifyToken: tokens.verifyToken,
    db,
  });
  const call = async (userId: string, claims: JWTPayload, path = DOOR, method = "GET") => {
    const bearer = await tokens.sign(userId, { session_id: SESSION, ...claims });
    const response = await app.request(path, {
      method,
      headers: { authorization: `Bearer ${bearer}`, "x-request-id": "same-id" },
    });
    return { status: response.status, body: (await response.json()) as unknown };
  };
  return { app, call };
}
type Call = ReturnType<typeof setup>["call"];

const codeOf = (body: unknown) => (body as Partial<ApiError>).error?.code;
/** Only the handler asks `check_admin`, so no such query means it did not run. */
const handlerRuns = (db: ReturnType<typeof createFakeDb>) =>
  db.calls.filter((query) => query.text.includes("check_admin")).length;

/** Proves the door is there: without it every path is 404, and a refusal proves nothing. */
async function expectAdminGetsIn(call: Call) {
  const { status } = await call(ADMIN, codeClaims(NOW));
  expect(status, "an admin with a code gets in").toBe(200);
}

describe("the admin door (B680)", () => {
  it("Given no log in, when an admin path is called, then it is 401", async () => {
    const { app, call } = setup();
    await expectAdminGetsIn(call);

    const door = await app.request(DOOR);
    const other = await app.request("/v1/admin/anything");

    expect([door.status, other.status]).toEqual([401, 401]);
  });

  it("Given an admin with a code, when they call an admin route, then it answers", async () => {
    const { call } = setup();

    const answer = await call(ADMIN, codeClaims(NOW));

    expect(answer).toEqual({ status: 200, body: { codeUntil: CODE_UNTIL } });
  });

  it("Given an admin with no code, when they call an admin route, then it is 403 `second_step_needed` and the handler does not run", async () => {
    const db = databaseWithAdmin();
    const { call } = setup(db);

    const { status, body } = await call(ADMIN, noCodeClaims());

    expect(status).toBe(403);
    expect(codeOf(body)).toBe("second_step_needed");
    expect(handlerRuns(db)).toBe(0);
  });

  it("Given a code exactly 12 hours old, when an admin route is called, then it answers; one second older, then it is 403 `second_step_needed`", async () => {
    const db = databaseWithAdmin();
    const { call } = setup(db);

    const last = await call(ADMIN, codeClaims(new Date(NOW.getTime() - 12 * HOUR)));
    const late = await call(ADMIN, codeClaims(new Date(NOW.getTime() - 12 * HOUR - 1000)));

    expect(last.status).toBe(200);
    expect(late.status).toBe(403);
    expect(codeOf(late.body)).toBe("second_step_needed");
    expect(handlerRuns(db)).toBe(1);
  });

  it.each([
    ["is not set up", undefined],
    ["refuses the connection", "ECONNREFUSED"],
    ["drops the connection", "CONNECTION_CLOSED"],
  ])(
    "Given the database can't be reached (it %s), when an admin route is called, then it is 503 and the handler does not run",
    async (_, code) => {
      const db = createFakeDb(() => {
        throw Object.assign(new Error("no connection"), { code });
      });
      const app = createApp({
        logger: createLogger("fatal"),
        errorReporter: createFakeErrorReporter(),
        verifyToken: tokens.verifyToken,
        ...(code ? { db } : {}),
      });
      const bearer = await tokens.sign(ADMIN, { session_id: SESSION, ...codeClaims(NOW) });

      const response = await app.request(DOOR, { headers: { authorization: `Bearer ${bearer}` } });

      expect(response.status).toBe(503);
      expect(handlerRuns(db)).toBe(0);
    },
  );
});

describe("the admin door: permissions (B680)", () => {
  it("Given an owner with a fresh code, when they call an admin route, then it is 404 with the same body as a path that does not exist", async () => {
    const { call } = setup();
    await expectAdminGetsIn(call);

    const door = await call(PERSON, { ...owner, ...codeClaims(NOW) });
    const nowhere = await call(PERSON, { ...owner, ...codeClaims(NOW) }, "/v1/no-such-path");

    expect(door.status).toBe(404);
    expect(door).toEqual(nowhere);
  });

  it("Given a tech, when they call an admin route, then it is 404 and the handler does not run", async () => {
    const db = databaseWithAdmin();
    const { call } = setup(db);
    await expectAdminGetsIn(call);
    const before = handlerRuns(db);

    const { status, body } = await call(PERSON, { ...tech, ...codeClaims(NOW) });

    expect(status).toBe(404);
    expect(codeOf(body)).toBe("not_found");
    expect(handlerRuns(db)).toBe(before);
  });

  it("Given a person who is not an admin and has no code, when they call an admin route, then it is 404, not 403", async () => {
    const { call } = setup();
    await expectAdminGetsIn(call);

    const { status, body } = await call(PERSON, noCodeClaims());

    expect(status).toBe(404);
    expect(codeOf(body)).toBe("not_found");
  });

  it("Given an admin whose row was removed after the first check, when the database refuses with `not_admin`, then it is 404 with the same body as a path that does not exist", async () => {
    await expectAdminGetsIn(setup().call);
    const { call } = setup(databaseWithAdmin("not_admin"));

    const door = await call(ADMIN, codeClaims(NOW));

    expect(door.status).toBe(404);
    expect(door).toEqual(await call(ADMIN, codeClaims(NOW), "/v1/no-such-path"));
  });

  it("Given every route of the contract under `/v1/admin`, when an owner calls it, then it is 404", async () => {
    const routes = apiRoutes.filter((route) => route.path.startsWith("/v1/admin"));
    const { call } = setup();
    await expectAdminGetsIn(call);

    const answers = await Promise.all(
      routes.map(async ({ id, method, path }) => {
        const real = path.replace(/\{\w+\}/g, BUSINESS);
        const { status } = await call(PERSON, { ...owner, ...codeClaims(NOW) }, real, method);
        return `${id} ${status}`;
      }),
    );

    expect(routes.length).toBeGreaterThan(0);
    expect(answers).toEqual(routes.map(({ id }) => `${id} 404`));
  });
});
