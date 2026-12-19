// Spec: agent-os/specs/2026-12-14-2030-db-api-tests (acceptance "Routes against the real database").
// Spec: agent-os/specs/2026-12-14-2350-business-details (acceptance, all API lines).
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

/** A signed-up person in no business creates one through the API. */
async function createBusinessAs(phone: string) {
  const userId = await db.signUp(phone);
  const token = await db.tokenFor(userId);
  const businessId = randomUUID();
  const response = await db.app().request("/v1/businesses", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${token.bearer}` },
    body: JSON.stringify({
      id: businessId,
      name: "Lone Star Locks",
      timeZone: "America/Chicago",
      tradePack: "locksmith",
    }),
  });
  return { userId, businessId, response };
}

describe("POST /v1/businesses against the real database", () => {
  it("given a signed-up person in no business, when they create a business through the API, then they get 201, and the database holds the business, their owner membership and the trade pack job types", async () => {
    const { userId, businessId, response } = await createBusinessAs("+15125550201");

    const answer = (await response.json()) as { jobTypes: unknown[] };
    const businesses =
      await db.admin`select name from identity.businesses where id = ${businessId}`;
    const memberships = await db.admin`
      select r.key from identity.memberships m
        join identity.roles r on r.business_id = m.business_id and r.id = m.role_id
       where m.business_id = ${businessId} and m.user_id = ${userId} and m.active`;
    const jobTypes = await db.admin`
      select trade_pack from jobs.job_types where business_id = ${businessId}`;

    expect(response.status).toBe(201);
    expect(businesses).toEqual([{ name: "Lone Star Locks" }]);
    expect(memberships).toEqual([{ key: "owner" }]);
    expect(jobTypes.length).toBeGreaterThan(0);
    expect(jobTypes.length).toBe(answer.jobTypes.length);
    expect(new Set(jobTypes.map((t) => t.trade_pack))).toEqual(new Set(["locksmith"]));
  });

  it("given that create, when the audit log is read, then its row names the person (auth.uid() came through asCaller)", async () => {
    const { userId, businessId, response } = await createBusinessAs("+15125550202");

    const rows = await db.admin`
      select actor_user_id from audit.log
       where business_id = ${businessId} and table_name = 'identity.businesses'`;

    expect(response.status).toBe(201);
    expect(rows).toEqual([{ actor_user_id: userId }]);
  });

  it("given the person's token taken after the create, when it is read, then it lists the business with the owner's actions", async () => {
    const { userId, businessId, response } = await createBusinessAs("+15125550203");
    const ownerActions = (await db.admin`select key from identity.permissions order by key`).map(
      (r) => r.key as string,
    );

    const token = await db.tokenFor(userId);

    expect(response.status).toBe(201);
    expect(Object.keys(token.caller.businesses)).toEqual([businessId]);
    expect([...(token.caller.businesses[businessId] ?? [])].sort()).toEqual(ownerActions);
  });
});

// B113: business details.

let phoneCount = 0;
const nextPhone = () => `+1512555${String(1130 + phoneCount++).padStart(4, "0")}`;

type App = ReturnType<TestDb["app"]>;

const send = async (app: App, bearer: string, method: string, path: string, body?: unknown) =>
  app.request(path, {
    method,
    headers: { "content-type": "application/json", authorization: `Bearer ${bearer}` },
    ...(body === undefined ? {} : { body: typeof body === "string" ? body : JSON.stringify(body) }),
  });

const codeOf = async (response: Response) =>
  ((await response.clone().json()) as ApiError).error.code;

interface Shop {
  app: App;
  businessId: string;
  ownerId: string;
  owner: string;
  get: () => Promise<Response>;
  patch: (body: unknown) => Promise<Response>;
}

/** An owner who made a business through the API, with a token that holds it. */
async function shop(timeZone = "America/New_York"): Promise<Shop> {
  const app = db.app();
  const ownerId = await db.signUp(nextPhone());
  const first = await db.tokenFor(ownerId);
  const businessId = randomUUID();
  const created = await send(app, first.bearer, "POST", "/v1/businesses", {
    id: businessId,
    name: "Key Pro",
    timeZone,
    tradePack: "locksmith",
  });
  expect(created.status).toBe(201);
  const { bearer: owner } = await db.tokenFor(ownerId);
  const path = `/v1/businesses/${businessId}`;
  return {
    app,
    businessId,
    ownerId,
    owner,
    get: () => send(app, owner, "GET", path),
    patch: (body) => send(app, owner, "PATCH", path, body),
  };
}

async function setPhone(businessId: string, phone: string) {
  await db.admin`update identity.businesses set phone = ${phone} where id = ${businessId}`;
}

async function saved(businessId: string) {
  const [row] = await db.admin`
    select name, phone, time_zone from identity.businesses where id = ${businessId}`;
  return row;
}

/** A person who joined the shop as a tech by invite. */
async function techOf(s: Shop) {
  const phone = nextPhone();
  const techId = await db.signUp(phone);
  const invite = await send(s.app, s.owner, "POST", "/v1/invites", {
    businessId: s.businessId,
    phone,
    name: "Ann",
  });
  expect(invite.status).toBe(201);
  const { token } = (await invite.json()) as { token: string };
  const joined = await send(s.app, (await db.tokenFor(techId)).bearer, "POST", "/v1/invites/join", {
    token,
  });
  expect(joined.status).toBe(200);
  return (await db.tokenFor(techId)).bearer;
}

const chicagoToday = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago" }).format(new Date());

describe("GET /v1/businesses/{businessId}", () => {
  it("given an owner, when they get their business details, then they see id, name, phone, address and time zone", async () => {
    const s = await shop();
    await setPhone(s.businessId, "+12145550100");

    const response = await s.get();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      business: {
        id: s.businessId,
        name: "Key Pro",
        phone: "+12145550100",
        address: null,
        timeZone: "America/New_York",
      },
    });
  });

  it("given a business with no address, when the owner gets its details, then address is null", async () => {
    const s = await shop();

    const response = await s.get();

    expect(response.status).toBe(200);
    expect(
      ((await response.json()) as { business: { address: unknown } }).business.address,
    ).toBeNull();
  });

  it("given a business with no phone, when the owner gets its details, then phone is null", async () => {
    const s = await shop();

    const response = await s.get();

    expect(response.status).toBe(200);
    expect(((await response.json()) as { business: { phone: unknown } }).business.phone).toBeNull();
  });
});

describe("PATCH /v1/businesses/{businessId}", () => {
  it("given an owner, when they change the name, then the answer and a new read show the new name and the phone and time zone stay", async () => {
    const s = await shop();
    await setPhone(s.businessId, "+12145550100");

    const response = await s.patch({ name: "Key Pro Locks" });
    const read = await s.get();

    const expected = {
      business: {
        id: s.businessId,
        name: "Key Pro Locks",
        phone: "+12145550100",
        address: null,
        timeZone: "America/New_York",
      },
    };
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(expected);
    expect(await read.json()).toEqual(expected);
  });

  it('given an owner, when they send a phone typed as "(214) 555-0106", then it is saved and answered as "+12145550106"', async () => {
    const s = await shop();

    const response = await s.patch({ phone: "(214) 555-0106" });

    expect(response.status).toBe(200);
    expect(((await response.json()) as { business: { phone: unknown } }).business.phone).toBe(
      "+12145550106",
    );
    expect((await saved(s.businessId))?.phone).toBe("+12145550106");
  });

  it("given a business with a phone, when the owner sends phone null, then the phone is cleared", async () => {
    const s = await shop();
    await setPhone(s.businessId, "+12145550100");

    const response = await s.patch({ phone: null });

    expect(response.status).toBe(200);
    expect(((await response.json()) as { business: { phone: unknown } }).business.phone).toBeNull();
    expect((await saved(s.businessId))?.phone).toBeNull();
  });

  it('given an owner, when they change the time zone to "America/Chicago", then the board\'s Today and Closed use Chicago days from the next read', async () => {
    // Kiritimati (UTC+14) is a different day from Chicago (UTC-6) for 20 hours of every 24.
    const s = await shop("Pacific/Kiritimati");

    const response = await s.patch({ timeZone: "America/Chicago" });
    const board = await send(s.app, s.owner, "GET", `/v1/board?businessId=${s.businessId}`);

    expect(response.status).toBe(200);
    expect(board.status).toBe(200);
    expect(await board.json()).toMatchObject({ timeZone: "America/Chicago", day: chicagoToday() });
  });

  it("given an owner, when they send the same values again, then they get 200 with the same business", async () => {
    const s = await shop();
    const body = { name: "Key Pro Locks", phone: "+12145550106", timeZone: "America/Chicago" };
    const first = await s.patch(body);

    const second = await s.patch(body);

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(await second.json()).toEqual(await first.json());
  });

  it("given an owner changed the name, when the audit log is read, then it has one update row by the owner naming the changed column, with the old and new name masked", async () => {
    const s = await shop();

    const response = await s.patch({ name: "Key Pro Locks" });
    const rows = await db.admin`
      select actor_user_id, changed_columns, before ->> 'name' as before_name,
             after ->> 'name' as after_name, after::text as after_text
        from audit.log
       where business_id = ${s.businessId} and action = 'identity.businesses.update'`;

    expect(response.status).toBe(200);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.actor_user_id).toBe(s.ownerId);
    expect(rows[0]?.changed_columns).toContain("name");
    expect(rows[0]?.changed_columns).not.toContain("phone");
    expect(rows[0]?.changed_columns).not.toContain("time_zone");
    expect(rows[0]?.before_name).toBe("changed");
    expect(rows[0]?.after_name).toBe("changed");
    expect(rows[0]?.after_text).not.toContain("Key Pro Locks");
  });
});

// Issue #171: the address in parts.
const dallas = {
  street: "100 Main St",
  unit: "Suite 4",
  city: "Dallas",
  region: "TX",
  postalCode: "75201",
  country: "US",
};

async function savedAddress(businessId: string) {
  const [row] = await db.admin`
    select address_street, address_unit, address_city, address_region, address_postal_code,
           address_country
      from identity.businesses where id = ${businessId}`;
  return row;
}

describe("PATCH /v1/businesses/{businessId} address", () => {
  it("given an owner, when they send an address in parts (street, unit, city, state, ZIP, country), then it is saved in those parts and answered the same way", async () => {
    const s = await shop();

    const response = await s.patch({ address: { ...dallas, street: " 100 Main St " } });
    const read = await s.get();

    expect(response.status).toBe(200);
    expect(
      ((await response.json()) as { business: { address: unknown } }).business.address,
    ).toEqual(dallas);
    expect(((await read.json()) as { business: { address: unknown } }).business.address).toEqual(
      dallas,
    );
    expect(await savedAddress(s.businessId)).toEqual({
      address_street: "100 Main St",
      address_unit: "Suite 4",
      address_city: "Dallas",
      address_region: "TX",
      address_postal_code: "75201",
      address_country: "US",
    });
  });

  it("given an address without a unit, when the owner sends it, then unit is null", async () => {
    const s = await shop();
    const { unit: _unit, ...noUnit } = dallas;

    const missing = await s.patch({ address: noUnit });
    const blank = await s.patch({ address: { ...dallas, unit: " " } });

    expect([missing.status, blank.status]).toEqual([200, 200]);
    expect(((await missing.json()) as { business: { address: unknown } }).business.address).toEqual(
      { ...dallas, unit: null },
    );
    expect(((await blank.json()) as { business: { address: unknown } }).business.address).toEqual({
      ...dallas,
      unit: null,
    });
  });

  it("given a business with an address, when the owner sends address null, then the address is cleared", async () => {
    const s = await shop();
    await s.patch({ address: dallas });

    const response = await s.patch({ address: null });

    expect(response.status).toBe(200);
    expect(
      ((await response.json()) as { business: { address: unknown } }).business.address,
    ).toBeNull();
    expect(Object.values((await savedAddress(s.businessId)) ?? {})).toEqual([
      null,
      null,
      null,
      null,
      null,
      null,
    ]);
  });

  it("given an owner changed the address, when the audit log is read, then the address columns are named and their values masked", async () => {
    const s = await shop();

    const response = await s.patch({ address: dallas });
    const rows = await db.admin`
      select changed_columns, after ->> 'address_street' as street, after::text as after_text
        from audit.log
       where business_id = ${s.businessId} and action = 'identity.businesses.update'`;

    expect(response.status).toBe(200);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.changed_columns).toEqual(
      expect.arrayContaining(["address_street", "address_city", "address_postal_code"]),
    );
    expect(rows[0]?.street).toBe("changed");
    expect(rows[0]?.after_text).not.toContain("Main St");
    expect(rows[0]?.after_text).not.toContain("75201");
  });

  it("given an address missing its street, city, state or ZIP, or a country that is not a 2-letter code, when sent, then 400 validation_failed and nothing changes", async () => {
    const s = await shop();
    const before = await savedAddress(s.businessId);
    const { city: _city, ...noCity } = dallas;
    const bodies = [
      { address: { ...dallas, street: " " } },
      { address: noCity },
      { address: { ...dallas, region: "" } },
      { address: { ...dallas, postalCode: "" } },
      { address: { ...dallas, country: "USA" } },
      { address: { ...dallas, country: "us" } },
      { name: "Key Pro Locks", address: { ...dallas, postalCode: "9".repeat(21) } },
    ];

    const responses = await Promise.all(bodies.map((body) => s.patch(body)));

    expect(responses.map((r) => r.status)).toEqual(bodies.map(() => 400));
    expect(await Promise.all(responses.map(codeOf))).toEqual(bodies.map(() => "validation_failed"));
    expect(await savedAddress(s.businessId)).toEqual(before);
    expect((await saved(s.businessId))?.name).toBe("Key Pro");
  });
});

describe("PATCH /v1/businesses/{businessId} errors", () => {
  it("given an empty body, when the owner sends it, then they get 400 validation_failed and nothing changes", async () => {
    const s = await shop();
    const before = await saved(s.businessId);

    const response = await s.patch({});

    expect(response.status).toBe(400);
    expect(await codeOf(response)).toBe("validation_failed");
    expect(await saved(s.businessId)).toEqual(before);
  });

  it("given a name of only spaces or over 80 characters, when sent, then 400 validation_failed", async () => {
    const s = await shop();

    const spaces = await s.patch({ name: "   " });
    const long = await s.patch({ name: "x".repeat(81) });

    expect([spaces.status, long.status]).toEqual([400, 400]);
    expect([await codeOf(spaces), await codeOf(long)]).toEqual([
      "validation_failed",
      "validation_failed",
    ]);
    expect((await saved(s.businessId))?.name).toBe("Key Pro");
  });

  it("given a phone that is not a valid number, when sent, then 400 validation_failed", async () => {
    const s = await shop();

    const response = await s.patch({ phone: "555-01" });

    expect(response.status).toBe(400);
    expect(await codeOf(response)).toBe("validation_failed");
    expect((await saved(s.businessId))?.phone).toBeNull();
  });

  it('given a time zone "Mars/Base" or "+05:00", when sent, then 400 validation_failed', async () => {
    const s = await shop();

    const mars = await s.patch({ timeZone: "Mars/Base" });
    const offset = await s.patch({ timeZone: "+05:00" });

    expect([mars.status, offset.status]).toEqual([400, 400]);
    expect([await codeOf(mars), await codeOf(offset)]).toEqual([
      "validation_failed",
      "validation_failed",
    ]);
    expect((await saved(s.businessId))?.time_zone).toBe("America/New_York");
  });

  it("given a time zone the runtime knows but the database does not, when sent, then 400 validation_failed and nothing changes", async () => {
    const s = await shop();
    const before = await saved(s.businessId);

    const response = await s.patch({ name: "Key Pro Locks", timeZone: "america/chicago" });

    expect(response.status).toBe(400);
    expect(await codeOf(response)).toBe("validation_failed");
    expect(await saved(s.businessId)).toEqual(before);
  });

  it("given a removed (soft deleted) business, when its owner reads or changes it, then 404 not_found", async () => {
    const s = await shop();
    const live = await s.get();
    await db.admin`update identity.businesses set deleted_at = now() where id = ${s.businessId}`;

    const read = await s.get();
    const change = await s.patch({ name: "Back Again" });

    expect(live.status).toBe(200);
    expect([read.status, change.status]).toEqual([404, 404]);
    expect([await codeOf(read), await codeOf(change)]).toEqual(["not_found", "not_found"]);
    expect((await saved(s.businessId))?.name).toBe("Key Pro");
  });
});

describe("business details permissions", () => {
  it("given a tech of the business, when they read or change its details, then they get 403 permission_denied and nothing changes", async () => {
    const s = await shop();
    const tech = await techOf(s);
    const before = await saved(s.businessId);
    const path = `/v1/businesses/${s.businessId}`;

    const read = await send(s.app, tech, "GET", path);
    const change = await send(s.app, tech, "PATCH", path, { name: "Ann Locks" });

    expect([read.status, change.status]).toEqual([403, 403]);
    expect([await codeOf(read), await codeOf(change)]).toEqual([
      "permission_denied",
      "permission_denied",
    ]);
    expect(await saved(s.businessId)).toEqual(before);
  });

  it("given the owner of business A, when they read or change business B, then they get 404 not_found and B is unchanged", async () => {
    const a = await shop();
    const b = await shop();
    const before = await saved(b.businessId);
    const path = `/v1/businesses/${b.businessId}`;

    const read = await send(a.app, a.owner, "GET", path);
    const change = await send(a.app, a.owner, "PATCH", path, { name: "Mine Now" });
    const own = await a.get();

    expect(own.status).toBe(200);
    expect([read.status, change.status]).toEqual([404, 404]);
    expect([await codeOf(read), await codeOf(change)]).toEqual(["not_found", "not_found"]);
    expect(await saved(b.businessId)).toEqual(before);
  });

  it("given a signed-in person with no business, when they read or change a business, then they get 403 no_business", async () => {
    const s = await shop();
    const { bearer } = await db.tokenFor(await db.signUp(nextPhone()));
    const path = `/v1/businesses/${s.businessId}`;

    const read = await send(s.app, bearer, "GET", path);
    const change = await send(s.app, bearer, "PATCH", path, { name: "Mine Now" });

    expect([read.status, change.status]).toEqual([403, 403]);
    expect([await codeOf(read), await codeOf(change)]).toEqual(["no_business", "no_business"]);
    expect((await saved(s.businessId))?.name).toBe("Key Pro");
  });
});

// B164: the business time zone for every member.
// Spec: agent-os/specs/2026-12-15-1150-business-time-zone (acceptance, route and permission lines).

/** A person who joined the shop as a tech by invite, with their id. */
async function joinedTech(s: Shop) {
  const phone = nextPhone();
  const userId = await db.signUp(phone);
  const invite = await send(s.app, s.owner, "POST", "/v1/invites", {
    businessId: s.businessId,
    phone,
    name: "Ann",
  });
  expect(invite.status).toBe(201);
  const { token } = (await invite.json()) as { token: string };
  const joined = await send(s.app, (await db.tokenFor(userId)).bearer, "POST", "/v1/invites/join", {
    token,
  });
  expect(joined.status).toBe(200);
  return { userId, bearer: (await db.tokenFor(userId)).bearer };
}

const timeZoneOf = (s: Shop, bearer: string, businessId = s.businessId) =>
  send(s.app, bearer, "GET", `/v1/businesses/${businessId}/time-zone`);

describe("GET /v1/businesses/{businessId}/time-zone", () => {
  it("given an owner, when they ask for their business time zone, then they get 200 with the business's IANA time zone", async () => {
    const s = await shop("America/Denver");

    const response = await timeZoneOf(s, s.owner);

    expect(response.status, await response.clone().text()).toBe(200);
    expect(await response.json()).toEqual({ timeZone: "America/Denver" });
  });

  it("given a tech of the business, when they ask for the business time zone, then they get 200 with the business's IANA time zone", async () => {
    const s = await shop("America/Phoenix");
    const tech = await joinedTech(s);

    const response = await timeZoneOf(s, tech.bearer);

    expect(response.status, await response.clone().text()).toBe(200);
    expect(await response.json()).toEqual({ timeZone: "America/Phoenix" });
  });

  it("given the owner changed the time zone, when a tech asks again, then they get the new zone at once (no new token needed)", async () => {
    const s = await shop("America/New_York");
    const tech = await joinedTech(s);
    const before = await timeZoneOf(s, tech.bearer);
    const changed = await s.patch({ timeZone: "America/Los_Angeles" });
    expect(changed.status).toBe(200);

    const after = await timeZoneOf(s, tech.bearer);

    expect(before.status, await before.clone().text()).toBe(200);
    expect(await before.json()).toEqual({ timeZone: "America/New_York" });
    expect(after.status).toBe(200);
    expect(await after.json()).toEqual({ timeZone: "America/Los_Angeles" });
  });
});

describe("GET /v1/businesses/{businessId}/time-zone permissions", () => {
  it("given a user of business A, when they ask for business B's time zone, then the answer is 404 not_found and no zone", async () => {
    const a = await shop("America/Chicago");
    const b = await shop("America/Denver");
    const own = await timeZoneOf(a, a.owner);

    const response = await timeZoneOf(a, a.owner, b.businessId);
    const answer = (await response.json()) as ApiError & { timeZone?: string };

    expect(own.status, await own.clone().text()).toBe(200);
    expect(response.status).toBe(404);
    expect(answer.error.code).toBe("not_found");
    expect(answer.timeZone).toBeUndefined();
  });

  it("given a tech disabled after their token was made, when they ask with that token, then the answer is 404 not_found (the database checks live)", async () => {
    const s = await shop();
    const tech = await joinedTech(s);
    const live = await timeZoneOf(s, tech.bearer);
    const disabled = await send(s.app, s.owner, "POST", "/v1/members/disable", {
      businessId: s.businessId,
      userId: tech.userId,
    });
    expect(disabled.status, await disabled.clone().text()).toBe(200);

    const response = await timeZoneOf(s, tech.bearer);

    expect(live.status, await live.clone().text()).toBe(200);
    expect(response.status).toBe(404);
    expect(await codeOf(response)).toBe("not_found");
  });

  it("given a business removed after the token was made, when a member asks, then the answer is 404 not_found", async () => {
    const s = await shop();
    const tech = await joinedTech(s);
    const live = await timeZoneOf(s, tech.bearer);
    await db.admin`update identity.businesses set deleted_at = now() where id = ${s.businessId}`;

    const owner = await timeZoneOf(s, s.owner);
    const member = await timeZoneOf(s, tech.bearer);

    expect(live.status, await live.clone().text()).toBe(200);
    expect([owner.status, member.status]).toEqual([404, 404]);
    expect([await codeOf(owner), await codeOf(member)]).toEqual(["not_found", "not_found"]);
  });
});

// B116: a person leaves a business.
// Spec: agent-os/specs/2026-12-19-0215-tech-leaves-business (acceptance, route lines).

describe("POST /v1/members/leave against the real database", () => {
  it("given a tech of the business, when they post leave, then the answer is 200 with their member not active", async () => {
    const s = await shop();
    const tech = await joinedTech(s);

    const response = await send(s.app, tech.bearer, "POST", "/v1/members/leave", {
      businessId: s.businessId,
    });

    expect(response.status, await response.clone().text()).toBe(200);
    expect(await response.json()).toEqual({
      member: { businessId: s.businessId, userId: tech.userId, active: false },
    });
    expect(
      await db.admin`
        select active, deleted_at is not null as removed from identity.memberships
         where business_id = ${s.businessId} and user_id = ${tech.userId}`,
    ).toEqual([{ active: false, removed: true }]);
  });
});

// B232: a tech's deletion request goes through the owner.
// Spec: agent-os/specs/2026-12-19-2300-tech-deletion-request (acceptance, route lines).

describe("POST /v1/members/erase against the real database", () => {
  it("Given the owner of the business, when they post erase for a tech, then the answer is 200 with the tech's business id, user id and erased time", async () => {
    const s = await shop();
    const tech = await joinedTech(s);

    const response = await send(s.app, s.owner, "POST", "/v1/members/erase", {
      businessId: s.businessId,
      userId: tech.userId,
    });

    expect(response.status, await response.clone().text()).toBe(200);
    const answer = (await response.json()) as {
      member: { businessId: string; userId: string; erasedAt: string };
    };
    expect(answer.member).toEqual({
      businessId: s.businessId,
      userId: tech.userId,
      erasedAt: expect.any(String),
    });
    expect(
      await db.admin`
        select active, deleted_at is not null as removed from identity.memberships
         where business_id = ${s.businessId} and user_id = ${tech.userId}`,
    ).toEqual([{ active: false, removed: true }]);
    expect(
      await db.admin`
        select name, phone, deleted_at is not null as removed from identity.users
         where id = ${tech.userId}`,
    ).toEqual([{ name: null, phone: null, removed: true }]);
  });
});
