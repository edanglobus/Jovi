// Spec: agent-os/specs/2026-12-15-0800-unavailable-mark (acceptance "API", "Permissions").
// Who is in the list lives in dispatch.unavailable_techs (supabase/tests/unavailable_techs.sql).
// These tests check the route on a real database: the answer, the checked field and who may ask.
import { randomUUID } from "node:crypto";
import type { ApiError } from "@jovi/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startTestDb, type TestDb } from "../../../../platform/testing";

let db: TestDb;

beforeAll(async () => {
  db = await startTestDb();
}, 60_000);

afterAll(async () => {
  await db?.stop();
});

let phoneCount = 0;
const nextPhone = () => `+1512555${String(8000 + phoneCount++).padStart(4, "0")}`;

interface Person {
  userId: string;
  bearer: string;
  app: ReturnType<TestDb["app"]>;
}

const call = (person: Person, method: string, path: string, body?: unknown) =>
  person.app.request(path, {
    method,
    headers: { "content-type": "application/json", authorization: `Bearer ${person.bearer}` },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

async function person(): Promise<Person> {
  const userId = await db.signUp(nextPhone());
  const { bearer } = await db.tokenFor(userId);
  return { userId, bearer, app: db.app({ db: db.openDb(2) }) };
}

/** An owner with a business, and techs who joined it by invite, as in the pilot. */
async function shop(techCount: number) {
  const owner = await person();
  const businessId = randomUUID();
  const created = await call(owner, "POST", "/v1/businesses", {
    id: businessId,
    name: "Lone Star Locks",
    timeZone: "America/Chicago",
    tradePack: "locksmith",
  });
  expect(created.status).toBe(201);
  const ownerCaller: Person = { ...owner, bearer: (await db.tokenFor(owner.userId)).bearer };

  const techs: Person[] = [];
  for (let i = 0; i < techCount; i++) {
    const tech = await person();
    const phone = await db.admin`select phone from auth.users where id = ${tech.userId}`;
    const invite = await call(ownerCaller, "POST", "/v1/invites", {
      businessId,
      phone: `+${phone[0]?.phone}`,
      name: `Tech ${i}`,
    });
    expect(invite.status).toBe(201);
    const { token } = (await invite.json()) as { token: string };
    const joined = await call(tech, "POST", "/v1/invites/join", { token });
    expect(joined.status).toBe(200);
    techs.push({ ...tech, bearer: (await db.tokenFor(tech.userId)).bearer });
  }
  return { businessId, owner: ownerCaller, techs };
}

const setAvailable = (businessId: string, tech: Person, available: boolean) =>
  call(tech, "PUT", "/v1/availability", { businessId, available });

const getUnavailable = (caller: Person, businessId: string) =>
  call(caller, "GET", `/v1/unavailable-techs?businessId=${businessId}`);

const errorOf = async (response: Response) => ((await response.clone().json()) as ApiError).error;

describe("GET /v1/unavailable-techs against the real database", () => {
  it("given an owner and an unavailable tech, when they get unavailable techs, then 200 with that tech's id", async () => {
    const s = await shop(2);
    const [, dan] = s.techs as [Person, Person];
    expect((await setAvailable(s.businessId, dan, false)).status).toBe(200);

    const response = await getUnavailable(s.owner, s.businessId);

    expect(response.status, await response.clone().text()).toBe(200);
    expect(await response.json()).toEqual({ techIds: [dan.userId] });
  }, 60_000);

  it("given a `businessId` that is not a UUID, when unavailable techs are read, then 400 `validation_failed`", async () => {
    const s = await shop(0);

    const response = await getUnavailable(s.owner, "not-a-business");

    expect(response.status).toBe(400);
    expect((await errorOf(response)).code).toBe("validation_failed");
  }, 60_000);
});

describe("unavailable techs permissions against the real database", () => {
  it("given a tech (no `job.view_all`), when they get unavailable techs, then 403 `permission_denied`", async () => {
    const s = await shop(1);
    const [ann] = s.techs as [Person];

    const response = await getUnavailable(ann, s.businessId);

    expect(response.status).toBe(403);
    expect((await errorOf(response)).code).toBe("permission_denied");
  }, 60_000);

  it("given an owner of business A, when they get unavailable techs of business B, then 404 `not_found`", async () => {
    const a = await shop(0);
    const b = await shop(1);
    const [bea] = b.techs as [Person];
    expect((await setAvailable(b.businessId, bea, false)).status).toBe(200);

    const response = await getUnavailable(a.owner, b.businessId);
    const own = await getUnavailable(a.owner, a.businessId);

    expect(own.status).toBe(200);
    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
    expect(await response.clone().text()).not.toContain(bea.userId);
  }, 60_000);
});
