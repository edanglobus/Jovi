// Spec: agent-os/specs/2026-12-23-2115-who-is-free-later (acceptance (a)): the route on a real database.
// Which techs are free lives in supabase/tests/techs_free_at.sql. These tests check that the route and
// the function fit: the times, the fields, and who may ask.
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
const nextPhone = () => `+1512556${String(1000 + phoneCount++).padStart(4, "0")}`;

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

/** 2:00 PM on a day in 2031 in Chicago. */
const TWO_PM = "2031-01-06T20:00:00.000Z";
const FIVE_PM = "2031-01-06T23:00:00.000Z";

/** A job of 60 minutes that the tech holds. */
async function takenJob(s: Awaited<ReturnType<typeof shop>>, tech: Person, scheduledAt: string) {
  const [type] = await db.admin`
    select id, fields from jobs.job_types where business_id = ${s.businessId} order by sort limit 1`;
  const jobId = randomUUID();
  const created = await call(s.owner, "POST", "/v1/jobs", {
    id: jobId,
    businessId: s.businessId,
    phone: nextPhone(),
    customerName: "Carla",
    address: "1 Main St, Austin",
    jobTypeId: type?.id,
    durationMinutes: 60,
    scheduledAt,
    urgent: false,
    customFields: Object.fromEntries(
      ((type?.fields ?? []) as { key: string; type: string; required: boolean }[])
        .filter((field) => field.required)
        .map((field) => [field.key, field.type === "number" ? 1 : "x"]),
    ),
  });
  expect(created.status, await created.clone().text()).toBe(201);
  const assigned = await call(s.owner, "POST", `/v1/jobs/${jobId}/assign`, {
    businessId: s.businessId,
    techId: tech.userId,
  });
  expect(assigned.status, await assigned.clone().text()).toBe(200);
}

const askFree = (caller: Person, businessId: string, query: Record<string, string> = {}) =>
  call(
    caller,
    "GET",
    `/v1/free-techs?${new URLSearchParams({ businessId, start: TWO_PM, minutes: "60", ...query })}`,
  );

const codeOf = async (response: Response) =>
  ((await response.clone().json()) as ApiError).error.code;

const byTechId = (a: { techId: string }, b: { techId: string }) => (a.techId < b.techId ? -1 : 1);

describe("GET /v1/free-techs against the real database", () => {
  it("Given an owner, a time and a length, then the API answers 200 with only `techId`, `isFree`, `freeUntil` and `takesOffers`", async () => {
    const s = await shop(2);
    const [ann, dan] = s.techs as [Person, Person];
    await takenJob(s, ann, FIVE_PM);
    await takenJob(s, dan, TWO_PM);
    const off = { businessId: s.businessId, available: false };
    expect((await call(dan, "PUT", "/v1/availability", off)).status).toBe(200);

    const response = await askFree(s.owner, s.businessId);

    expect(response.status, await response.clone().text()).toBe(200);
    expect(await response.json()).toEqual({
      techs: [
        { techId: ann.userId, isFree: true, freeUntil: FIVE_PM, takesOffers: true },
        { techId: dan.userId, isFree: false, freeUntil: null, takesOffers: false },
      ].sort(byTechId),
    });
  });

  it("Given an owner with no other tech, then the API answers 200 with an empty list", async () => {
    const s = await shop(0);

    const response = await askFree(s.owner, s.businessId);

    expect(response.status, await response.clone().text()).toBe(200);
    expect(await response.json()).toEqual({ techs: [] });
  });

  it("Given `minutes` 4, 1441, 60.5 or left out, or a `start` that is not a UTC time or is in year 0000, then 400 `validation_failed`", async () => {
    const s = await shop(0);
    const wrong = [
      { minutes: "4" },
      { minutes: "1441" },
      { minutes: "60.5" },
      { start: "tomorrow" },
      { start: "0000-01-01T00:00:00Z" },
    ];

    const answers = await Promise.all([
      ...wrong.map((query) => askFree(s.owner, s.businessId, query)),
      call(s.owner, "GET", `/v1/free-techs?businessId=${s.businessId}&start=${TWO_PM}`),
    ]);

    expect(answers.map((one) => one.status)).toEqual([400, 400, 400, 400, 400, 400]);
    expect(new Set(await Promise.all(answers.map(codeOf)))).toEqual(new Set(["validation_failed"]));
  });
});

describe("GET /v1/free-techs against the real database (Permissions)", () => {
  it("Given a tech without `job.assign`, then 403 `permission_denied`; not signed in, then 401", async () => {
    const s = await shop(1);
    const [ann] = s.techs as [Person];

    const tech = await askFree(ann, s.businessId);
    const nobody = await ann.app.request(
      `/v1/free-techs?businessId=${s.businessId}&start=${TWO_PM}&minutes=60`,
    );

    expect([tech.status, nobody.status]).toEqual([403, 401]);
    expect(await codeOf(tech)).toBe("permission_denied");
  });

  it("Given an owner of business A, when they ask for business B, then 404 `not_found`", async () => {
    const a = await shop(0);
    const b = await shop(1);
    const [bea] = b.techs as [Person];

    const own = await askFree(a.owner, a.businessId);
    const other = await askFree(a.owner, b.businessId);

    expect([own.status, other.status]).toEqual([200, 404]);
    expect(await codeOf(other)).toBe("not_found");
    expect(await other.clone().text()).not.toContain(bea.userId);
  });

  it("Given `job.assign` was taken away after the token was issued, then 403 `permission_denied`", async () => {
    const s = await shop(1);
    await db.admin`
      delete from identity.role_permissions p using identity.memberships m
       where m.user_id = ${s.owner.userId} and m.business_id = ${s.businessId}
         and p.role_id = m.role_id and p.permission_key = 'job.assign'`;

    const response = await askFree(s.owner, s.businessId);

    expect(response.status).toBe(403);
    expect(await codeOf(response)).toBe("permission_denied");
  });
});
