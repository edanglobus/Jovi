// The admin door through both checks: the token in the API, Auth's own records in the database (B680).
// Spec: agent-os/specs/2026-12-26-2140-admin-door
import { randomUUID } from "node:crypto";
import type { ApiError } from "@jovi/shared";
import type { JWTPayload } from "jose";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  codeClaims,
  createSignedTokens,
  type SignedTokens,
  startTestDb,
  type TestDb,
} from "../testing";

let db: TestDb;
let tokens: SignedTokens;

beforeAll(async () => {
  db = await startTestDb();
  tokens = await createSignedTokens();
}, 60_000);

afterAll(async () => {
  await db?.stop();
});

/** Auth keeps the time of a code in whole seconds in the token. */
const codeAt = new Date(Math.floor(Date.now() / 1000) * 1000 - 5 * 60_000);

/** An admin with no business and a confirmed device. */
async function admin() {
  const userId = randomUUID();
  await db.admin`insert into auth.users (id) values (${userId})`;
  await db.admin`
    insert into auth.mfa_factors (id, user_id, factor_type, status, created_at, updated_at)
    values (${randomUUID()}, ${userId}, 'totp', 'verified', now(), now())`;
  await db.admin`insert into platform.admins (user_id) values (${userId})`;
  return userId;
}

/** A session that only logged in. */
async function logIn(userId: string) {
  const id = randomUUID();
  await db.admin`insert into auth.sessions (id, user_id, aal) values (${id}, ${userId}, 'aal1')`;
  await saveStep(id, "otp");
  return id;
}

async function enterCode(sessionId: string) {
  await db.admin`
    update auth.sessions s set aal = 'aal2',
           factor_id = (select f.id from auth.mfa_factors f where f.user_id = s.user_id)
     where s.id = ${sessionId}`;
  await saveStep(sessionId, "totp");
}

const saveStep = (sessionId: string, method: string) => db.admin`
  insert into auth.mfa_amr_claims (id, session_id, authentication_method, created_at, updated_at)
  values (${randomUUID()}, ${sessionId}, ${method},
          ${codeAt.toISOString()}::timestamptz, ${codeAt.toISOString()}::timestamptz)`;

/** GET /v1/admin/door with a token that says there is a code, whatever the database says. */
async function openDoor(userId: string, claims: JWTPayload) {
  const bearer = await tokens.sign(userId, { ...codeClaims(codeAt), ...claims });
  const response = await db
    .app({ verifyToken: tokens.verifyToken })
    .request("/v1/admin/door", { headers: { authorization: `Bearer ${bearer}` } });
  const body = (await response.json()) as Partial<ApiError> & { codeUntil?: string };
  return { status: response.status, code: body.error?.code, body };
}

describe("GET /v1/admin/door on a real database (B680)", () => {
  it("Given an admin with a code, when they call GET `/v1/admin/door`, then it is 200 with `codeUntil`, and nothing else", async () => {
    const userId = await admin();
    const sessionId = await logIn(userId);
    await enterCode(sessionId);

    const { status, body } = await openDoor(userId, { session_id: sessionId });

    expect(status).toBe(200);
    expect(body).toEqual({
      codeUntil: new Date(codeAt.getTime() + 12 * 3_600_000).toISOString(),
    });
  });

  it("Given the token says there is a code and the database has none, when GET `/v1/admin/door` is called, then it is 403 `second_step_needed`", async () => {
    const userId = await admin();
    const sessionId = await logIn(userId);

    const answer = await openDoor(userId, { session_id: sessionId });

    expect(answer).toMatchObject({ status: 403, code: "second_step_needed" });
  });

  it.each([
    ["no session id", {}],
    ["one that is not a UUID", { session_id: "not-a-uuid" }],
  ])(
    "Given the token has %s, when GET `/v1/admin/door` is called, then it is 403 `second_step_needed`",
    async (_, claims) => {
      const userId = await admin();
      await enterCode(await logIn(userId));

      const answer = await openDoor(userId, claims);

      expect(answer).toMatchObject({ status: 403, code: "second_step_needed" });
    },
  );

  it("Given an admin whose row was removed, when they call with a token that is still good, then it is 404", async () => {
    const userId = await admin();
    const sessionId = await logIn(userId);
    await enterCode(sessionId);
    const before = await openDoor(userId, { session_id: sessionId });
    await db.admin`delete from platform.admins where user_id = ${userId}`;

    const after = await openDoor(userId, { session_id: sessionId });

    expect(before.status).toBe(200);
    expect(after).toMatchObject({ status: 404, code: "not_found" });
  });
});
