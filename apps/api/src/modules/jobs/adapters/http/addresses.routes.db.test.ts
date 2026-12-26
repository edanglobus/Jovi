// Spec: agent-os/specs/2026-12-19-0310-places-one-lookup (B226). Runs with `pnpm test:db`: one paid
// Places lookup per picked job, through the real routes on a real database. The maps fake counts
// each paid call (resolve). The database rules are in supabase/tests/picked_places.sql.
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFakeMapsProvider, type PlaceAddress } from "../../../../integrations/maps";
import type { Db } from "../../../../platform/db";
import { createLogger } from "../../../../platform/logger";
import { errorTextWithoutId, startTestDb, type TestDb } from "../../../../platform/testing";

let db: TestDb;

beforeAll(async () => {
  db = await startTestDb();
}, 120_000);

afterAll(async () => {
  await db?.stop();
});

const BROOKLYN = "fake-412-7th-ave";
const AUSTIN = "fake-9-oak-ave";
const SESSION = "0193b6a0-7c00-7000-8000-0000000000aa";
/** What must never be logged: the place id, the address and the point. */
const SECRETS = [BROOKLYN, "412 7th Ave", "40.6635", "-73.9826"];

/** The maps fake, counting each paid call (resolve). `answers` change what the nth call finds. */
function countingMaps(answers: Partial<Record<number, Partial<PlaceAddress>>> = {}) {
  const maps = createFakeMapsProvider();
  const resolves: string[] = [];
  return {
    ...maps,
    resolves,
    resolve: async (input: { placeId: string; sessionToken: string }) => {
      resolves.push(input.placeId);
      const found = await maps.resolve(input);
      const changed = answers[resolves.length];
      return found && changed ? { ...found, ...changed } : found;
    },
  };
}

/** A real Db that throws a database error on any call whose text holds `failing`. */
function failingDb(failing: string): Db {
  const real = db.openDb();
  return {
    ...real,
    asCaller: (userId, work) =>
      real.asCaller(userId, (query) =>
        work((text, params) => {
          if (text.includes(failing)) {
            throw Object.assign(new Error("connection terminated unexpectedly"), {
              code: "08006",
            });
          }
          return query(text, params);
        }),
      ),
  };
}

/** One test app: its own maps fake, captured log lines and, if asked, a failing database. */
function appWith(options: { maps?: ReturnType<typeof countingMaps>; fail?: string } = {}) {
  const maps = options.maps ?? countingMaps();
  const lines: string[] = [];
  const app = db.app({
    maps,
    logger: createLogger("debug", {}, (line) => lines.push(line)),
    ...(options.fail ? { db: failingDb(options.fail) } : {}),
  });
  const send = (bearer: string, method: string, path: string, payload: unknown) =>
    app.request(path, {
      method,
      headers: { "content-type": "application/json", authorization: `Bearer ${bearer}` },
      body: JSON.stringify(payload),
    });
  return { maps, lines, send };
}

let phones = 0;
const nextPhone = () => `+1512556${String(1000 + ++phones).slice(-4)}`;

async function ownerWithBusiness() {
  const phone = nextPhone();
  const userId = await db.signUp(phone);
  const businessId = randomUUID();
  const { bearer } = await db.tokenFor(userId);
  const created = await db.app().request("/v1/businesses", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${bearer}` },
    body: JSON.stringify({
      id: businessId,
      name: `Locks ${phone}`,
      timeZone: "America/Chicago",
      tradePack: "locksmith",
    }),
  });
  expect(created.status).toBe(201);
  const [type] = await db.admin<{ id: string }[]>`
    select id from jobs.job_types where business_id = ${businessId} and fields = '[]'::jsonb limit 1`;
  // A new token: the first one was made before the business, so it holds no rights there.
  return {
    userId,
    businessId,
    jobTypeId: type?.id as string,
    bearer: (await db.tokenFor(userId)).bearer,
  };
}

/** A second owner of the same business, added as an invite would. */
async function secondOwner(businessId: string) {
  const phone = nextPhone();
  const userId = await db.signUp(phone);
  await db.admin`
    insert into identity.users (id, phone, name) values (${userId}, ${phone}, 'Otto')
    on conflict (id) do nothing`;
  await db.admin`
    insert into identity.memberships (business_id, user_id, role_id, active)
    select ${businessId}, ${userId}, id, true from identity.roles
     where business_id = ${businessId} and key = 'owner'`;
  return { userId, bearer: (await db.tokenFor(userId)).bearer };
}

type Owner = Awaited<ReturnType<typeof ownerWithBusiness>>;

const newJob = (owner: Owner, extra: Record<string, unknown> = {}) => ({
  id: randomUUID(),
  businessId: owner.businessId,
  phone: nextPhone(),
  address: "412 7th Ave, Brooklyn, NY 11215, USA",
  jobTypeId: owner.jobTypeId,
  customFields: {},
  allowOpenJob: true,
  ...extra,
});

const resolveBody = (owner: { businessId: string }, placeId: string) => ({
  businessId: owner.businessId,
  placeId,
  sessionToken: SESSION,
});

/** The job's saved place as 'city ZIP lat lng', or null. */
async function placeOf(jobId: string) {
  const [row] = await db.admin<{ place: string }[]>`
    select concat_ws(' ', city, postal_code, lat, lng) as place from jobs.job_places
     where job_id = ${jobId}`;
  return row?.place ?? null;
}

const BROOKLYN_PLACE = "Brooklyn 11215 40.6635 -73.9826";
const AUSTIN_PLACE = "Austin 78701 30.2672 -97.7431";

/** Warn or error lines that carry a reason field. */
const reasonLines = (lines: string[]) =>
  lines
    .map((line) => JSON.parse(line) as Record<string, unknown>)
    .filter((entry) => ["WARNING", "ERROR"].includes(String(entry.severity)) && "reason" in entry);

describe("one paid lookup per picked job", () => {
  it("Given an owner resolved a `placeId` (one maps call), when they create a job with that `placeId`, then the job's place is saved with the resolved city, ZIP, lat and lng and maps is not asked again", async () => {
    const owner = await ownerWithBusiness();
    const { maps, send } = appWith();
    expect(
      (await send(owner.bearer, "POST", "/v1/addresses/resolve", resolveBody(owner, BROOKLYN)))
        .status,
    ).toBe(200);
    const job = newJob(owner, { placeId: BROOKLYN });

    const response = await send(owner.bearer, "POST", "/v1/jobs", job);

    expect(response.status).toBe(201);
    expect(await placeOf(job.id)).toBe(BROOKLYN_PLACE);
    expect(maps.resolves).toEqual([BROOKLYN]);
  });

  it("Given an owner resolved a `placeId`, when they edit a job's address with that `placeId`, then the resolved place replaces the old one and maps is not asked again", async () => {
    const owner = await ownerWithBusiness();
    const { maps, send } = appWith();
    const job = newJob(owner, { placeId: BROOKLYN });
    expect((await send(owner.bearer, "POST", "/v1/jobs", job)).status).toBe(201);
    expect(
      (await send(owner.bearer, "POST", "/v1/addresses/resolve", resolveBody(owner, AUSTIN)))
        .status,
    ).toBe(200);
    const paidBefore = maps.resolves.length;

    const response = await send(owner.bearer, "PATCH", `/v1/jobs/${job.id}`, {
      businessId: owner.businessId,
      address: "9 Oak Ave, Austin, TX 78701, USA",
      placeId: AUSTIN,
    });

    expect(response.status).toBe(200);
    expect(await placeOf(job.id)).toBe(AUSTIN_PLACE);
    expect(maps.resolves).toHaveLength(paidBefore);
  });

  it("Given no resolved pick for that `placeId` (resolve failed or never ran), when the owner creates a job with it, then maps is asked once and the place is saved", async () => {
    const owner = await ownerWithBusiness();
    const { maps, send } = appWith();
    const job = newJob(owner, { placeId: BROOKLYN });

    const response = await send(owner.bearer, "POST", "/v1/jobs", job);

    expect(response.status).toBe(201);
    expect(maps.resolves).toEqual([BROOKLYN]);
    expect(await placeOf(job.id)).toBe(BROOKLYN_PLACE);
  });

  it("Given a pick resolved more than 24 hours ago, when the owner creates a job with it, then maps is asked once and the new answer is saved", async () => {
    const owner = await ownerWithBusiness();
    const { maps, send } = appWith({ maps: countingMaps({ 2: { city: "Park Slope" } }) });
    expect(
      (await send(owner.bearer, "POST", "/v1/addresses/resolve", resolveBody(owner, BROOKLYN)))
        .status,
    ).toBe(200);
    const [aged] = await db.admin<{ n: number }[]>`
      with aged as (
        update jobs.picked_places set resolved_at = now() - interval '25 hours'
         where business_id = ${owner.businessId} returning 1)
      select count(*)::int as n from aged`;
    expect(aged?.n).toBe(1);
    const job = newJob(owner, { placeId: BROOKLYN });

    const response = await send(owner.bearer, "POST", "/v1/jobs", job);

    expect(response.status).toBe(201);
    expect(maps.resolves).toEqual([BROOKLYN, BROOKLYN]);
    expect(await placeOf(job.id)).toBe("Park Slope 11215 40.6635 -73.9826");
  });

  it("Given owner A resolved a `placeId`, when owner B of the same business creates a job with it, then maps is asked once (a pick is the caller's own)", async () => {
    const ownerA = await ownerWithBusiness();
    const ownerB = await secondOwner(ownerA.businessId);
    const { maps, send } = appWith();
    expect(
      (await send(ownerA.bearer, "POST", "/v1/addresses/resolve", resolveBody(ownerA, BROOKLYN)))
        .status,
    ).toBe(200);
    const [remembered] = await db.admin<{ n: number }[]>`
      select count(*)::int as n from jobs.picked_places where business_id = ${ownerA.businessId}`;
    expect(remembered?.n).toBe(1);
    const job = newJob(ownerA, { placeId: BROOKLYN });

    const response = await send(ownerB.bearer, "POST", "/v1/jobs", job);

    expect(response.status).toBe(201);
    expect(maps.resolves).toEqual([BROOKLYN, BROOKLYN]);
    expect(await placeOf(job.id)).toBe(BROOKLYN_PLACE);
  });

  it("Given resolve answers a place but remembering it fails, when the phone resolves, then the address is still answered (200) and the log has the reason only", async () => {
    const owner = await ownerWithBusiness();
    const { lines, send } = appWith({ fail: "remember_pick" });

    const response = await send(
      owner.bearer,
      "POST",
      "/v1/addresses/resolve",
      resolveBody(owner, BROOKLYN),
    );

    expect(response.status).toBe(200);
    expect(((await response.json()) as { address: { city: string } }).address.city).toBe(
      "Brooklyn",
    );
    expect(reasonLines(lines).some((entry) => /pick/i.test(String(entry.message)))).toBe(true);
    for (const secret of SECRETS) expect(lines.join("\n")).not.toContain(secret);
  });

  it("Given a remembered pick, when it is logged, then the log has no place id, address, lat or lng", async () => {
    const owner = await ownerWithBusiness();
    const { lines, send } = appWith();
    expect(
      (await send(owner.bearer, "POST", "/v1/addresses/resolve", resolveBody(owner, BROOKLYN)))
        .status,
    ).toBe(200);

    const response = await send(
      owner.bearer,
      "POST",
      "/v1/jobs",
      newJob(owner, { placeId: BROOKLYN }),
    );

    expect(response.status).toBe(201);
    const [remembered] = await db.admin<{ n: number }[]>`
      select count(*)::int as n from jobs.picked_places where business_id = ${owner.businessId}`;
    expect(remembered?.n).toBe(1);
    expect(lines.length).toBeGreaterThan(0);
    for (const secret of SECRETS) expect(lines.join("\n")).not.toContain(secret);
  });
});

describe("no paid lookup that saves nothing", () => {
  it("Given a job already made, when its create is replayed with a `placeId`, then maps is not asked and the answer is the existing job", async () => {
    const owner = await ownerWithBusiness();
    const { maps, send } = appWith();
    const job = newJob(owner, { placeId: BROOKLYN });
    const first = await send(owner.bearer, "POST", "/v1/jobs", job);
    expect(first.status).toBe(201);
    const paidBefore = maps.resolves.length;

    const again = await send(owner.bearer, "POST", "/v1/jobs", job);

    expect(again.status).toBeLessThan(300);
    expect(((await again.json()) as { job: { id: string } }).job.id).toBe(job.id);
    expect(maps.resolves).toHaveLength(paidBefore);
  });

  it("Given a job id already used for another job, when a create with a `placeId` sends it, then maps is not asked and the answer is `job_id_taken`", async () => {
    const ownerA = await ownerWithBusiness();
    const ownerB = await ownerWithBusiness();
    const { maps, send } = appWith();
    const taken = newJob(ownerA);
    expect((await send(ownerA.bearer, "POST", "/v1/jobs", taken)).status).toBe(201);

    const response = await send(
      ownerB.bearer,
      "POST",
      "/v1/jobs",
      newJob(ownerB, { id: taken.id, placeId: BROOKLYN }),
    );

    expect(response.status).toBe(409);
    expect(((await response.json()) as { error: { code: string } }).error.code).toBe(
      "job_id_taken",
    );
    expect(maps.resolves).toEqual([]);
  });

  it("Given a job id that does not exist in the caller's business, when the owner edits its address with a `placeId`, then the answer is 404 and maps is not asked", async () => {
    const owner = await ownerWithBusiness();
    const { maps, send } = appWith();

    const response = await send(owner.bearer, "PATCH", `/v1/jobs/${randomUUID()}`, {
      businessId: owner.businessId,
      address: "412 7th Ave, Brooklyn, NY 11215, USA",
      placeId: BROOKLYN,
    });

    expect(response.status).toBe(404);
    expect(maps.resolves).toEqual([]);
  });
});

describe("right check error", () => {
  it("Given the live right check throws a database error, when the owner creates a job with a `placeId`, then maps is not asked, the job is created (201) with no place and the log has the reason only", async () => {
    const owner = await ownerWithBusiness();
    const { maps, lines, send } = appWith({ fail: "check_job_create" });
    const job = newJob(owner, { placeId: BROOKLYN });

    const response = await send(owner.bearer, "POST", "/v1/jobs", job);

    expect(response.status).toBe(201);
    expect(maps.resolves).toEqual([]);
    expect(await placeOf(job.id)).toBeNull();
    expect(reasonLines(lines).length).toBeGreaterThan(0);
    for (const secret of SECRETS) expect(lines.join("\n")).not.toContain(secret);
  });

  it("Given the live right check throws a database error, when the owner edits a job's address with a `placeId`, then maps is not asked, the edit is saved and the place is cleared", async () => {
    const owner = await ownerWithBusiness();
    const job = newJob(owner, { placeId: BROOKLYN });
    expect((await appWith().send(owner.bearer, "POST", "/v1/jobs", job)).status).toBe(201);
    expect(await placeOf(job.id)).toBe(BROOKLYN_PLACE);
    const { maps, send } = appWith({ fail: "check_job_create" });

    const response = await send(owner.bearer, "PATCH", `/v1/jobs/${job.id}`, {
      businessId: owner.businessId,
      address: "9 Oak Ave, Austin, TX 78701, USA",
      placeId: AUSTIN,
    });

    expect(response.status).toBe(200);
    expect(((await response.json()) as { job: { address: string } }).job.address).toBe(
      "9 Oak Ave, Austin, TX 78701, USA",
    );
    expect(maps.resolves).toEqual([]);
    expect(await placeOf(job.id)).toBeNull();
  });
});

describe("permissions", () => {
  it("Given business A's owner, when business B's owner edits A's job with a `placeId`, then the answer is not found, maps is not asked and no place is saved", async () => {
    const ownerA = await ownerWithBusiness();
    const ownerB = await ownerWithBusiness();
    const { maps, send } = appWith();
    const job = newJob(ownerA);
    expect((await send(ownerA.bearer, "POST", "/v1/jobs", job)).status).toBe(201);

    const response = await send(ownerB.bearer, "PATCH", `/v1/jobs/${job.id}`, {
      businessId: ownerB.businessId,
      address: "412 7th Ave, Brooklyn, NY 11215, USA",
      placeId: BROOKLYN,
    });

    expect(response.status).toBe(404);
    expect(maps.resolves).toEqual([]);
    expect(await placeOf(job.id)).toBeNull();
  });
});

// Spec: agent-os/specs/2026-12-25-2350-paid-features/b678.md (The routes)
describe("the month's address searches (B678)", () => {
  async function used(businessId: string) {
    const [row] = await db.admin<{ used: number }[]>`
      select coalesce(sum(used), 0)::int as used from billing.usage
       where business_id = ${businessId} and feature = 'address_search'`;
    return row?.used;
  }
  /** This business has `limit` searches a month, whatever its plan says. */
  const limitTo = (businessId: string, limit: number) => db.admin`
    insert into billing.business_features (business_id, feature, kind, is_on, month_limit)
    values (${businessId}, 'address_search', 'stops', true, ${limit})`;
  const suggestBody = (owner: Owner, sessionToken = SESSION) => ({
    businessId: owner.businessId,
    text: "412 7th",
    sessionToken,
  });

  it("Given a session that suggested and then picked, when the month is read, then one search is counted", async () => {
    const owner = await ownerWithBusiness();
    const { send } = appWith();

    const suggested = await send(owner.bearer, "POST", "/v1/addresses/suggest", suggestBody(owner));
    const picked = await send(
      owner.bearer,
      "POST",
      "/v1/addresses/resolve",
      resolveBody(owner, BROOKLYN),
    );

    expect([suggested.status, picked.status]).toEqual([200, 200]);
    expect(await used(owner.businessId)).toBe(1);
  });

  it("Given a Google business search, when the month is read, then it is counted as an address search", async () => {
    const owner = await ownerWithBusiness();
    const { send } = appWith();

    const response = await send(
      owner.bearer,
      "POST",
      `/v1/businesses/${owner.businessId}/google-places/suggest`,
      { text: "Bright Home", sessionToken: SESSION },
    );

    expect(response.status).toBe(200);
    expect(await used(owner.businessId)).toBe(1);
  });

  it("Given business A at its limit, when business B searches, then B gets suggestions", async () => {
    const ownerA = await ownerWithBusiness();
    const ownerB = await ownerWithBusiness();
    await limitTo(ownerA.businessId, 0);
    const { send } = appWith();

    const ofA = await send(ownerA.bearer, "POST", "/v1/addresses/suggest", suggestBody(ownerA));
    const ofB = await send(ownerB.bearer, "POST", "/v1/addresses/suggest", suggestBody(ownerB));

    expect([ofA.status, ofB.status]).toEqual([503, 200]);
    expect([await used(ownerA.businessId), await used(ownerB.businessId)]).toEqual([0, 1]);
  });

  it("Given a place Google does not know, when the month is read, then its search was given back", async () => {
    const owner = await ownerWithBusiness();
    const { send } = appWith();

    const unknown = await send(
      owner.bearer,
      "POST",
      "/v1/addresses/resolve",
      resolveBody(owner, "unknown-place"),
    );

    expect(unknown.status).toBe(404);
    const [key] = await db.admin<{ given_back: boolean }[]>`
      select given_back from billing.usage_keys where business_id = ${owner.businessId}`;
    expect(key?.given_back).toBe(true);
    expect(await used(owner.businessId)).toBe(0);
  });

  it("Given no address searches left, when a job is saved with a picked place, then it saves with the address as typed", async () => {
    const owner = await ownerWithBusiness();
    await limitTo(owner.businessId, 0);
    const { maps, send } = appWith();
    const job = newJob(owner, { placeId: BROOKLYN });

    const response = await send(owner.bearer, "POST", "/v1/jobs", job);

    expect(response.status).toBe(201);
    expect(((await response.json()) as { job: { address: string } }).job.address).toBe(job.address);
    expect(maps.resolves).toEqual([]);
    expect(await placeOf(job.id)).toBeNull();
  });
});

// Spec: agent-os/specs/2026-12-25-2350-paid-features/b734.md (The route)
describe("a person's address searches a day (B734)", () => {
  /** An owner who used all 100 of their searches today. */
  async function ownerAtTheirNumber() {
    const owner = await ownerWithBusiness();
    await db.admin.begin(async (tx) => {
      await tx`select set_config('request.jwt.claims', ${JSON.stringify({ sub: owner.userId })}, true)`;
      await tx`
        select billing.take(${owner.businessId}, 'address_search', 'before-' || n, 1)
          from generate_series(1, 100) n`;
    });
    const [month] = await db.admin<{ used: number }[]>`
      select used from billing.usage where business_id = ${owner.businessId}`;
    expect(month?.used).toBe(100);
    return owner;
  }

  it("Given a person at their number, when suggest is called, then the answer is 503 `address_search_off`, no vendor is called, and the answer names no number", async () => {
    const owner = await ownerAtTheirNumber();
    const maps = countingMaps();
    const suggests: string[] = [];
    const app = db.app({
      maps: {
        ...maps,
        suggest: (input) => {
          suggests.push(input.text);
          return maps.suggest(input);
        },
      },
    });

    const response = await app.request("/v1/addresses/suggest", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${owner.bearer}`,
        "x-request-id": "person-at-their-number",
      },
      body: JSON.stringify({
        businessId: owner.businessId,
        text: "412 7th",
        sessionToken: SESSION,
      }),
    });

    expect(response.status).toBe(503);
    const text = await errorTextWithoutId(response, "person-at-their-number");
    expect((JSON.parse(text) as { error: { code: string } }).error.code).toBe("address_search_off");
    expect(text).not.toMatch(/\d/);
    expect(suggests).toEqual([]);
  });

  it("Given a person at their number, when a job is saved with a picked place that was not read before, then it saves with the address as typed", async () => {
    const owner = await ownerAtTheirNumber();
    const { maps, send } = appWith();
    const job = newJob(owner, { placeId: BROOKLYN });

    const response = await send(owner.bearer, "POST", "/v1/jobs", job);

    expect(response.status).toBe(201);
    expect(((await response.json()) as { job: { address: string } }).job.address).toBe(job.address);
    expect(maps.resolves).toEqual([]);
    expect(await placeOf(job.id)).toBeNull();
  });
});
