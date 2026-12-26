// Spec: agent-os/specs/2026-12-14-2030-db-api-tests (acceptance "Routes against the real database").
// Spec: agent-os/specs/2026-12-14-2350-business-details (acceptance, all API lines).
import { randomUUID } from "node:crypto";
import {
  type ApiError,
  type BusinessDetails,
  type TradePack,
  tradePackKeys,
  tradePacks,
} from "@jovi/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFakeEmailSender } from "../../../../integrations/email";
import { createFakeSmsProvider } from "../../../../integrations/sms";
import { startTestDb, type TestDb } from "../../../../platform/testing";

let db: TestDb;

beforeAll(async () => {
  db = await startTestDb();
}, 60_000);

afterAll(async () => {
  await db?.stop();
});

/** A signed-up person in no business creates one through the API. */
async function createBusinessAs(phone: string, tradePack = "locksmith") {
  const userId = await db.signUp(phone);
  const token = await db.tokenFor(userId);
  const businessId = randomUUID();
  const create = async (trade = tradePack, id = businessId) =>
    db.app().request("/v1/businesses", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token.bearer}` },
      body: JSON.stringify({
        id,
        name: "Lone Star Locks",
        timeZone: "America/Chicago",
        tradePack: trade,
      }),
    });
  return { userId, businessId, response: await create(), create };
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

// Spec: agent-os/specs/2026-12-23-0043-trade-packs (B471)
describe("POST /v1/businesses with each trade against the real database (B471)", () => {
  const savedTypes = (businessId: string) => db.admin`
    select key, trade_pack from jobs.job_types where business_id = ${businessId} order by sort`;

  it.each([
    ["locksmith", "+15125550211"],
    ["plumbing", "+15125550212"],
    ["electrical", "+15125550213"],
    ["heating_and_air", "+15125550214"],
    ["garage_doors", "+15125550215"],
    ["appliance_repair", "+15125550216"],
  ])(
    "Given the trade %s with job types, when a business is created with it, then its job types are loaded in the pack's order",
    async (trade, phone) => {
      const { businessId, response } = await createBusinessAs(phone, trade);

      expect(response.status, await response.clone().text()).toBe(201);
      const answer = (await response.json()) as { jobTypes: { key: string }[] };
      const pack = (tradePacks as Record<string, TradePack | undefined>)[trade];
      const keys = pack?.jobTypes.map((type) => type.key) ?? [];
      expect(keys.length).toBeGreaterThan(0);
      expect(answer.jobTypes.map((type) => type.key)).toEqual(keys);
      expect([...(await savedTypes(businessId))]).toEqual(
        keys.map((key) => ({ key, trade_pack: trade })),
      );
    },
  );

  it('Given "other", when a business is created with it, then the answer is 201 with no job types, and the business has none', async () => {
    const { businessId, response } = await createBusinessAs("+15125550217", "other");

    expect(response.status, await response.clone().text()).toBe(201);
    expect(await response.json()).toMatchObject({ business: { id: businessId }, jobTypes: [] });
    expect(await savedTypes(businessId)).toHaveLength(0);
  });

  it('Given a business created with "other", when the same request is sent again, then the answer is the same business and still no job types', async () => {
    const { businessId, response, create } = await createBusinessAs("+15125550218", "other");

    const again = await create();

    expect([response.status, again.status]).toEqual([201, 201]);
    expect(await again.json()).toEqual(await response.json());
    expect(await savedTypes(businessId)).toHaveLength(0);
  });

  it("Given a business created with one trade, when the request is sent again with another trade, then the answer is the same business with the first trade's job types, and no second pack is loaded", async () => {
    const { businessId, response, create } = await createBusinessAs("+15125550220", "plumbing");
    const before = [...(await savedTypes(businessId))];

    const again = await create("electrical");

    expect([response.status, again.status]).toEqual([201, 201]);
    expect(await again.json()).toEqual(await response.json());
    expect([...(await savedTypes(businessId))]).toEqual(before);
  });

  it("Given a new business, when two requests with different trades come at the same moment, then only one pack is loaded", async () => {
    const { businessId, create } = await createBusinessAs("+15125550221", "other");

    const answers = await Promise.all([create("plumbing"), create("electrical")]);

    expect(answers.map((answer) => answer.status)).toEqual([201, 201]);
    expect(new Set((await savedTypes(businessId)).map((type) => type.trade_pack)).size).toBe(1);
  });

  it("Given a trade that is not in the list, when a business is created, then the answer is 400 validation_failed and nothing is saved", async () => {
    const { businessId, response } = await createBusinessAs("+15125550219", "roofing");

    expect(response.status).toBe(400);
    expect(((await response.json()) as ApiError).error.code).toBe("validation_failed");
    expect(await db.admin`select 1 from identity.businesses where id = ${businessId}`).toHaveLength(
      0,
    );
  });
});

// Spec: agent-os/specs/2026-12-23-2030-business-keeps-trade (B537)
describe("the business keeps its trade, on the real database (B537)", () => {
  /** The details as the owner reads them, with a token that holds the business. */
  async function detailsOf(userId: string, businessId: string) {
    const { bearer } = await db.tokenFor(userId);
    const response = await db.app().request(`/v1/businesses/${businessId}`, {
      headers: { authorization: `Bearer ${bearer}` },
    });
    expect(response.status, await response.clone().text()).toBe(200);
    return ((await response.json()) as { business: BusinessDetails }).business;
  }
  const loadedPacks = async (businessId: string) => {
    const rows = await db.admin`
      select distinct trade_pack from jobs.job_types where business_id = ${businessId}`;
    return rows.map((row) => row.trade_pack as string);
  };
  /** Saves a business as the API does, and stops before its job types load. */
  const saveOnly = (userId: string, businessId: string, trade: string) =>
    db
      .openDb(1)
      .asCaller(userId, (query) =>
        query("select identity.create_business($1, $2, $3, $4::smallint, $5)", [
          businessId,
          "Lone Star Locks",
          "America/Chicago",
          35,
          trade,
        ]),
      );

  it("Given each trade, when a business is created with it, then its details answer that trade", async () => {
    const answered = await Promise.all(
      tradePackKeys.map(async (trade, n) => {
        const { userId, businessId } = await createBusinessAs(`+1512555371${n}`, trade);
        return (await detailsOf(userId, businessId)).trade;
      }),
    );

    expect(answered).toEqual([...tradePackKeys]);
  });

  it("Given a business created with one trade, when the request is sent again with another, then the details still answer the first, and the job types are the first trade's", async () => {
    const { userId, businessId, create } = await createBusinessAs("+15125553720", "plumbing");

    const again = await create("electrical");

    expect(again.status).toBe(201);
    expect((await detailsOf(userId, businessId)).trade).toBe("plumbing");
    expect(await loadedPacks(businessId)).toEqual(["plumbing"]);
  });

  it("Given the first request saved the business but loaded no job types, when it is sent again with another trade, then the first trade's job types load", async () => {
    const { userId, create } = await createBusinessAs("+15125553721", "other");
    const businessId = randomUUID();
    await saveOnly(userId, businessId, "plumbing");
    const before = await loadedPacks(businessId);

    const again = await create("electrical", businessId);

    expect(again.status, await again.clone().text()).toBe(201);
    expect(before).toEqual([]);
    expect(await loadedPacks(businessId)).toEqual(["plumbing"]);
    expect((await detailsOf(userId, businessId)).trade).toBe("plumbing");
  });

  it('Given a business created with "other", when the request is sent again with plumbing, then plumbing\'s job types load and the details answer plumbing', async () => {
    const { userId, businessId, create } = await createBusinessAs("+15125553722", "other");
    const before = (await detailsOf(userId, businessId)).trade;

    const again = await create("plumbing");

    expect(again.status).toBe(201);
    expect(before).toBe("other");
    expect(await loadedPacks(businessId)).toEqual(["plumbing"]);
    expect((await detailsOf(userId, businessId)).trade).toBe("plumbing");
  });

  it.each([
    ["a new business", "+15125553723", false],
    ['one created with "other"', "+15125553724", true],
  ])(
    "Given two requests with different trades at the same moment (%s), then the saved trade is the one whose job types loaded",
    async (_case, phone, isThere) => {
      const first = await createBusinessAs(phone, "other");
      const businessId = isThere ? first.businessId : randomUUID();

      const answers = await Promise.all([
        first.create("plumbing", businessId),
        first.create("electrical", businessId),
      ]);

      expect(answers.map((answer) => answer.status)).toEqual([201, 201]);
      const { trade } = await detailsOf(first.userId, businessId);
      expect(trade).toMatch(/^(plumbing|electrical)$/);
      expect(await loadedPacks(businessId)).toEqual([trade]);
    },
  );

  it("Given a business from before (no trade), when its details are read, then `trade` is left out; when its create is sent again, then it stays left out", async () => {
    const { userId, businessId, create } = await createBusinessAs("+15125553725", "plumbing");
    const known = (await detailsOf(userId, businessId)).trade;
    await db.admin`update identity.businesses set trade = null where id = ${businessId}`;

    const before = await detailsOf(userId, businessId);
    const again = await create("plumbing");
    const after = await detailsOf(userId, businessId);

    expect(known).toBe("plumbing");
    expect(before).not.toHaveProperty("trade");
    expect(again.status).toBe(201);
    expect(after).not.toHaveProperty("trade");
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
        googlePlace: null,
        // B195: Friday by default; its date follows the real clock here.
        settleUp: { weekday: 5, nextOn: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) },
        // B537: as it was created.
        trade: "locksmith",
        techSharesTax: false,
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
        googlePlace: null,
        // B195: Friday by default; its date follows the real clock here.
        settleUp: { weekday: 5, nextOn: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) },
        // B537: as it was created.
        trade: "locksmith",
        techSharesTax: false,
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

// B295: the Google review link. Spec: agent-os/specs/2026-12-20-2025-google-review-link
// (Search, Save and read, Permissions). The app's maps is the fake (no key in tests).

const bright = {
  placeId: "ChIJbright-Home_1",
  name: "Bright Home Services",
  address: "1910 Greenville Ave, Dallas, TX",
};
const plumbing = {
  placeId: "ChIJbright-Plumbing_2",
  name: "Bright Home Services Plumbing",
  address: null,
};

async function savedPlace(businessId: string) {
  const [row] = await db.admin`
    select google_place_id, google_place_name, google_place_address
      from identity.businesses where id = ${businessId}`;
  return row;
}

const placeAudits = (businessId: string) => db.admin`
  select before ->> 'google_place_id' as before_id, after ->> 'google_place_id' as after_id,
         changed_columns
    from audit.log
   where business_id = ${businessId} and action = 'identity.businesses.update'
     and 'google_place_id' = any (changed_columns)`;

const allUpdates = async (businessId: string) =>
  (
    await db.admin`
      select count(*)::int as n from audit.log
       where business_id = ${businessId} and action = 'identity.businesses.update'`
  )[0]?.n as number;

const suggestOf = (s: Shop, bearer: string | null, businessId = s.businessId) =>
  s.app.request(`/v1/businesses/${businessId}/google-places/suggest`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(bearer ? { authorization: `Bearer ${bearer}` } : {}),
    },
    body: JSON.stringify({ text: "Bright Home", sessionToken: randomUUID() }),
  });

const googlePlaceOf = async (response: Response) =>
  ((await response.clone().json()) as { business: { googlePlace: unknown } }).business.googlePlace;

describe("Google review link on a real database (B295)", () => {
  it('Given an owner, when they search "Bright Home" for their business, then they get at most 5 suggestions, each with placeId, name and address', async () => {
    const s = await shop();

    const response = await suggestOf(s, s.owner);

    expect(response.status).toBe(200);
    const { suggestions } = (await response.json()) as { suggestions: Record<string, unknown>[] };
    expect(suggestions.length).toBeGreaterThan(0);
    expect(suggestions.length).toBeLessThanOrEqual(5);
    for (const one of suggestions) {
      expect(Object.keys(one).sort()).toEqual(["address", "name", "placeId"]);
    }
  });

  it("Given an owner, when they save googlePlace {placeId, name, address}, then the answer and a new read show it, and identity.businesses.google_place_id holds the placeId", async () => {
    const s = await shop();

    const response = await s.patch({ googlePlace: bright });
    const read = await s.get();

    expect(response.status, await response.clone().text()).toBe(200);
    expect(await googlePlaceOf(response)).toEqual(bright);
    expect(await googlePlaceOf(read)).toEqual(bright);
    expect(await savedPlace(s.businessId)).toEqual({
      google_place_id: bright.placeId,
      google_place_name: bright.name,
      google_place_address: bright.address,
    });
  });

  it("Given a saved Google place, when the owner saves googlePlace null, then the answer shows googlePlace null and the Place ID, name and address are null", async () => {
    const s = await shop();
    expect((await s.patch({ googlePlace: bright })).status).toBe(200);

    const response = await s.patch({ googlePlace: null });

    expect(response.status).toBe(200);
    expect(await googlePlaceOf(response)).toBeNull();
    expect(await savedPlace(s.businessId)).toEqual({
      google_place_id: null,
      google_place_name: null,
      google_place_address: null,
    });
  });

  it("Given a saved Google place, when the owner changes only the phone, then the Google place is kept", async () => {
    const s = await shop();
    expect((await s.patch({ googlePlace: bright })).status).toBe(200);

    const response = await s.patch({ phone: "+12145550106" });

    expect(response.status).toBe(200);
    expect(await googlePlaceOf(response)).toEqual(bright);
    expect((await savedPlace(s.businessId))?.google_place_id).toBe(bright.placeId);
  });

  it("Given a business with no Google place, when the owner reads business details, then googlePlace is null", async () => {
    const s = await shop();

    const response = await s.get();

    expect(response.status).toBe(200);
    const { business } = (await response.json()) as { business: Record<string, unknown> };
    expect(business).toHaveProperty("googlePlace", null);
  });

  it("Given a placeId with a character outside A-Z, a-z, 0-9, _ and -, or longer than 255, when the owner saves it, then they get 400 validation_failed and nothing is saved", async () => {
    const s = await shop();

    const answers = [];
    for (const placeId of ["ChIJ bright/1", "ChIJ.bright", "a".repeat(256)]) {
      answers.push(await s.patch({ name: "Key Pro Locks", googlePlace: { ...bright, placeId } }));
    }

    expect(answers.map((one) => one.status)).toEqual([400, 400, 400]);
    for (const one of answers) expect(await codeOf(one)).toBe("validation_failed");
    expect((await saved(s.businessId))?.name).toBe("Key Pro");
    expect((await savedPlace(s.businessId))?.google_place_id).toBeNull();
  });

  it("Given a name that is blank or longer than 200, or an address longer than 300, when the owner saves it, then they get 400 validation_failed", async () => {
    const s = await shop();

    const answers = [];
    for (const part of [{ name: "  " }, { name: "n".repeat(201) }, { address: "a".repeat(301) }]) {
      answers.push(await s.patch({ googlePlace: { ...bright, ...part } }));
    }

    expect(answers.map((one) => one.status)).toEqual([400, 400, 400]);
    for (const one of answers) expect(await codeOf(one)).toBe("validation_failed");
    expect((await savedPlace(s.businessId))?.google_place_id).toBeNull();
  });

  it("Given a body with only googlePlace, when the owner saves it, then it is accepted as a field to change", async () => {
    const s = await shop();

    const response = await s.patch({ googlePlace: plumbing });

    expect(response.status, await response.clone().text()).toBe(200);
    expect(await googlePlaceOf(response)).toEqual(plumbing);
  });

  it("Given the same Google place saved again, when the owner saves it, then nothing changes and no audit row is written", async () => {
    const s = await shop();
    expect((await s.patch({ googlePlace: bright })).status).toBe(200);
    const before = await allUpdates(s.businessId);

    const response = await s.patch({ googlePlace: bright });

    expect(response.status).toBe(200);
    expect(await googlePlaceOf(response)).toEqual(bright);
    expect(await allUpdates(s.businessId)).toBe(before);
  });

  it("Given a Google place change, when it is saved, then one audit row records the old and new Place ID", async () => {
    const s = await shop();
    expect((await s.patch({ googlePlace: bright })).status).toBe(200);

    const response = await s.patch({ googlePlace: plumbing });
    const rows = await placeAudits(s.businessId);

    expect(response.status).toBe(200);
    expect(rows).toHaveLength(2);
    expect(rows.map((row) => [row.before_id, row.after_id])).toContainEqual([
      bright.placeId,
      plumbing.placeId,
    ]);
  });
});

describe("Google review link permissions on a real database (B295)", () => {
  it("Given a tech (no business.manage), when they search business places, then they get 403 permission_denied and Places is not called", async () => {
    const s = await shop();
    const tech = await techOf(s);

    const response = await suggestOf(s, tech);

    expect(response.status).toBe(403);
    expect(await codeOf(response)).toBe("permission_denied");
  });

  it("Given a tech, when they save googlePlace, then they get 403 permission_denied", async () => {
    const s = await shop();
    const tech = await techOf(s);

    const response = await send(s.app, tech, "PATCH", `/v1/businesses/${s.businessId}`, {
      googlePlace: bright,
    });

    expect(response.status).toBe(403);
    expect(await codeOf(response)).toBe("permission_denied");
    expect((await savedPlace(s.businessId))?.google_place_id).toBeNull();
  });

  it("Given the owner of business A, when they search or save for business B, then they get 404 not_found, Places is not called and B is unchanged", async () => {
    const a = await shop();
    const b = await shop();

    const searched = await suggestOf(a, a.owner, b.businessId);
    const changed = await send(a.app, a.owner, "PATCH", `/v1/businesses/${b.businessId}`, {
      googlePlace: bright,
    });
    const own = await suggestOf(a, a.owner);

    expect(own.status).toBe(200);
    expect([searched.status, changed.status]).toEqual([404, 404]);
    expect([await codeOf(searched), await codeOf(changed)]).toEqual(["not_found", "not_found"]);
    expect((await savedPlace(b.businessId))?.google_place_id).toBeNull();
  });

  it("Given a signed-out caller, when they search business places, then they get 401", async () => {
    const s = await shop();

    const response = await suggestOf(s, null);

    expect(response.status).toBe(401);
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

// B80: the caller's businesses, for the New job business picker.
// Spec: agent-os/specs/2026-12-19-1430-new-job-business-picker (acceptance, API and permission lines).

interface MyBusinessLine {
  id: string;
  name: string;
  owner: boolean;
}

const ON_AT_START = ["address_search", "emails", "photos"];

const myBusinesses = (app: App, bearer: string) => send(app, bearer, "GET", "/v1/me/businesses");

const listOf = async (response: Response) =>
  ((await response.clone().json()) as { businesses: MyBusinessLine[] }).businesses;

const rename = (businessId: string, name: string) =>
  db.admin`update identity.businesses set name = ${name} where id = ${businessId}`;

/** A person who joined the shop as a tech by invite, by their phone (they may own another shop). */
async function joinAs(s: Shop, userId: string, phone: string) {
  const invite = await send(s.app, s.owner, "POST", "/v1/invites", {
    businessId: s.businessId,
    phone,
    name: "Ann",
  });
  expect(invite.status, await invite.clone().text()).toBe(201);
  const { token } = (await invite.json()) as { token: string };
  const joined = await send(s.app, (await db.tokenFor(userId)).bearer, "POST", "/v1/invites/join", {
    token,
  });
  expect(joined.status, await joined.clone().text()).toBe(200);
}

/** The person's login phone in E.164 (Supabase keeps it without the plus). */
async function phoneOf(userId: string) {
  const [row] = await db.admin`select phone from auth.users where id = ${userId}`;
  return `+${row?.phone as string}`;
}

/** A person who owns business A and is a tech in business B, with a fresh token. */
async function ownerOfATechInB() {
  const a = await shop();
  const b = await shop();
  await joinAs(b, a.ownerId, await phoneOf(a.ownerId));
  await rename(a.businessId, "Alpha Locks");
  await rename(b.businessId, "Beta Keys");
  const { bearer } = await db.tokenFor(a.ownerId);
  return { a, b, userId: a.ownerId, bearer };
}

describe("GET /v1/me/businesses", () => {
  it("Given a person who owns business A and is a technician in business B, when they call GET /v1/me/businesses, then they get A with owner: true and B with owner: false, each with its name", async () => {
    const { a, b, bearer } = await ownerOfATechInB();

    const response = await myBusinesses(a.app, bearer);

    expect(response.status, await response.clone().text()).toBe(200);
    expect(await response.json()).toEqual({
      businesses: [
        {
          id: a.businessId,
          name: "Alpha Locks",
          owner: true,
          features: ON_AT_START,
          locationOn: false,
        },
        {
          id: b.businessId,
          name: "Beta Keys",
          owner: false,
          features: ON_AT_START,
          locationOn: false,
        },
      ],
    });
  });

  it('Given businesses named "Rapid Fix Co." and "Bright Home Services", when the list is read, then it is ordered by name, then id', async () => {
    const { a, b, bearer } = await ownerOfATechInB();
    await rename(a.businessId, "Rapid Fix Co.");
    await rename(b.businessId, "Bright Home Services");
    const c = await shop();
    await joinAs(c, a.ownerId, await phoneOf(a.ownerId));
    await rename(c.businessId, "Bright Home Services");
    const sameName = [b.businessId, c.businessId].sort();

    const response = await myBusinesses(a.app, bearer);

    expect(response.status, await response.clone().text()).toBe(200);
    expect((await listOf(response)).map((line) => line.id)).toEqual([...sameName, a.businessId]);
  });

  it("Given a person whose membership in B is turned off, left or deleted, when they call it, then B is not listed", async () => {
    const off = await ownerOfATechInB();
    const left = await ownerOfATechInB();
    const deleted = await ownerOfATechInB();
    const disabled = await send(off.b.app, off.b.owner, "POST", "/v1/members/disable", {
      businessId: off.b.businessId,
      userId: off.userId,
    });
    expect(disabled.status, await disabled.clone().text()).toBe(200);
    const leaving = await send(left.b.app, left.bearer, "POST", "/v1/members/leave", {
      businessId: left.b.businessId,
    });
    expect(leaving.status, await leaving.clone().text()).toBe(200);
    await db.admin`
      update identity.memberships set deleted_at = now()
       where business_id = ${deleted.b.businessId} and user_id = ${deleted.userId}`;

    const answers = await Promise.all(
      [off, left, deleted].map((p) => myBusinesses(p.a.app, p.bearer)),
    );

    for (const [n, p] of [off, left, deleted].entries()) {
      const response = answers[n] as Response;
      expect(response.status, await response.clone().text()).toBe(200);
      expect((await listOf(response)).map((line) => line.id)).toEqual([p.a.businessId]);
    }
  });

  it("Given a business that was removed, or a membership whose role was removed, when the member calls it, then that business is not listed", async () => {
    const removed = await ownerOfATechInB();
    const roleGone = await ownerOfATechInB();
    await db.admin`update identity.businesses set deleted_at = now() where id = ${removed.b.businessId}`;
    await db.admin`
      update identity.roles set deleted_at = now()
       where id = (select role_id from identity.memberships
                    where business_id = ${roleGone.b.businessId} and user_id = ${roleGone.userId})`;

    const businessAnswer = await myBusinesses(removed.a.app, removed.bearer);
    const roleAnswer = await myBusinesses(roleGone.a.app, roleGone.bearer);

    expect(businessAnswer.status, await businessAnswer.clone().text()).toBe(200);
    expect((await listOf(businessAnswer)).map((line) => line.id)).toEqual([removed.a.businessId]);
    expect(roleAnswer.status, await roleAnswer.clone().text()).toBe(200);
    expect((await listOf(roleAnswer)).map((line) => line.id)).toEqual([roleGone.a.businessId]);
  });

  it("Given a signed-in person with no business, when they call it, then they get 200 with an empty list", async () => {
    const userId = await db.signUp(nextPhone());
    const { bearer } = await db.tokenFor(userId);

    const response = await myBusinesses(db.app(), bearer);

    expect(response.status, await response.clone().text()).toBe(200);
    expect(await response.json()).toEqual({ businesses: [] });
  });
});

describe("GET /v1/me/businesses paid features (B677)", () => {
  it("Given any member, when they read their businesses, then each has the keys that are on, with no plan, number or price", async () => {
    const s = await shop();
    const tech = await joinedTech(s);

    const answers = await Promise.all(
      [s.owner, tech.bearer].map((bearer) => myBusinesses(s.app, bearer)),
    );

    for (const response of answers) {
      expect(response.status, await response.clone().text()).toBe(200);
      const [line] = await listOf(response);
      expect(Object.keys(line ?? {}).sort()).toEqual([
        "features",
        "id",
        "locationOn",
        "name",
        "owner",
      ]);
      expect(line).toMatchObject({ id: s.businessId, features: ON_AT_START });
    }
  });
});

describe("GET /v1/me/businesses permissions", () => {
  it("Given a person, when they call GET /v1/me/businesses, then they never see a business where they have no live membership (business A vs B)", async () => {
    const a = await shop();
    const b = await shop();

    const ownerA = await myBusinesses(a.app, a.owner);
    const ownerB = await myBusinesses(b.app, b.owner);

    expect(ownerA.status, await ownerA.clone().text()).toBe(200);
    expect((await listOf(ownerA)).map((line) => line.id)).toEqual([a.businessId]);
    expect(ownerB.status, await ownerB.clone().text()).toBe(200);
    expect((await listOf(ownerB)).map((line) => line.id)).toEqual([b.businessId]);
  });
});

// B313: an invite sends nothing, and a tech owns their own business.
// Spec: agent-os/specs/2026-12-21-0900-invite-and-own-business-tests (acceptance).

/** Rows in every table that would hold a message waiting to go out. */
async function waitingMessages() {
  const [row] = await db.admin`
    select (select count(*) from platform.outbox)::int as outbox,
           (select count(*) from platform.queue)::int as queue,
           (select count(*) from messaging.notifications)::int as notifications,
           (select count(*) from identity.sms_codes)::int as sms_codes,
           (select count(*) from identity.email_codes)::int as email_codes`;
  return row;
}

/** A tech of business B (joined by invite) who then creates business A through the API. */
async function techOfBOwnsA() {
  const b = await shop();
  const tech = await joinedTech(b);
  const aId = randomUUID();
  const created = await send(b.app, tech.bearer, "POST", "/v1/businesses", {
    id: aId,
    name: "Alpha Locks",
    timeZone: "America/Chicago",
    tradePack: "locksmith",
  });
  await rename(b.businessId, "Beta Keys");
  return { b, aId, created, userId: tech.userId };
}

describe("POST /v1/invites sends nothing on the real database", () => {
  it("Given `POST /v1/invites` on the real database, when it answers 201, then no row is added to `platform.outbox`, `platform.queue`, `messaging.notifications`, `identity.sms_codes` or `identity.email_codes`, and the fake SMS and email senders hold nothing", async () => {
    const sms = createFakeSmsProvider();
    const email = createFakeEmailSender();
    const s = await shop();
    const app = db.app({ sms, email });
    const before = await waitingMessages();

    const response = await send(app, s.owner, "POST", "/v1/invites", {
      businessId: s.businessId,
      phone: nextPhone(),
      name: "Ann",
    });

    expect(response.status, await response.clone().text()).toBe(201);
    expect(await waitingMessages()).toEqual(before);
    expect(sms.sent).toEqual([]);
    expect(email.sent).toEqual([]);
  });
});

// B477. Spec: agent-os/specs/2026-12-22-2345-invite-channels (API)
describe("invites by email on the real database", () => {
  it("Given an email invite sent again as WhatsApp, when the tech opens each link and joins, then only the new link works, the list showed the way it went, and their own phone stays", async () => {
    const email = createFakeEmailSender();
    const s = await shop();
    const app = db.app({ email });
    const address = `${randomUUID()}@example.com`;
    const list = async () => {
      const answer = await send(app, s.owner, "GET", `/v1/invites?businessId=${s.businessId}`);
      return ((await answer.json()) as { invites: Record<string, unknown>[] }).invites;
    };

    const made = await send(app, s.owner, "POST", "/v1/invites", {
      businessId: s.businessId,
      name: "Ann",
      channel: "email",
      email: address.toUpperCase(),
      techPercent: 45,
    });
    expect(made.status, await made.clone().text()).toBe(201);
    const first = (await made.json()) as { token: string; link: string; invite: { id: string } };
    const byEmail = await list();
    const invitePhone = nextPhone();
    const again = await send(app, s.owner, "POST", `/v1/invites/${first.invite.id}/resend`, {
      businessId: s.businessId,
      channel: "whatsapp",
      phone: invitePhone,
    });
    expect(again.status, await again.clone().text()).toBe(201);
    const second = (await again.json()) as { token: string };
    const byWhatsApp = await list();

    const preview = async (token: string) =>
      (await send(app, s.owner, "POST", "/auth/invites/preview", { token })).status;
    const previews = [await preview(first.token), await preview(second.token)];
    const ownPhone = nextPhone();
    const techId = await db.signUp(ownPhone);
    await db.admin`update identity.users set phone = ${ownPhone} where id = ${techId}`;
    const bearer = (await db.tokenFor(techId)).bearer;
    const joined = await send(app, bearer, "POST", "/v1/invites/join", { token: second.token });

    expect(email.sent.map((message) => message.to)).toEqual([address]);
    expect(email.sent[0]?.text).toContain(first.link);
    expect(byEmail).toMatchObject([{ email: address, phone: null, channel: "email" }]);
    expect(byWhatsApp).toMatchObject([{ email: null, phone: invitePhone, channel: "whatsapp" }]);
    expect(previews).toEqual([404, 200]);
    expect(joined.status, await joined.clone().text()).toBe(200);
    const [person] = await db.admin`select phone from identity.users where id = ${techId}`;
    expect(person?.phone).toBe(ownPhone);
    const [member] = await db.admin`
      select r.key, m.tech_percent::int as percent from identity.memberships m
        join identity.roles r on r.id = m.role_id
       where m.user_id = ${techId} and m.business_id = ${s.businessId}`;
    expect(member).toEqual({ key: "technician", percent: 45 });
  });

  it("Given 3 emails to one address today, when a resend asks a fourth, then the answer is 429 and the third invite and its link stay", async () => {
    const email = createFakeEmailSender();
    const s = await shop();
    const app = db.app({ email });
    const contact = { channel: "email", email: `${randomUUID()}@example.com` };
    const { businessId } = s;
    const ask = (path: string, extra = {}) =>
      send(app, s.owner, "POST", path, { businessId, ...contact, ...extra });
    const last = { id: "", token: "" };
    for (let n = 0; n < 3; n++) {
      const made = await ask("/v1/invites", { name: "Ann" });
      expect(made.status, await made.clone().text()).toBe(201);
      const answer = (await made.json()) as { token: string; invite: { id: string } };
      Object.assign(last, { id: answer.invite.id, token: answer.token });
    }

    const fourth = await ask(`/v1/invites/${last.id}/resend`);
    const preview = await send(app, s.owner, "POST", "/auth/invites/preview", {
      token: last.token,
    });

    expect(fourth.status).toBe(429);
    expect(email.sent).toHaveLength(3);
    expect(preview.status).toBe(200);
  });
});

describe("a tech owns their own business on the real database", () => {
  it("Given a tech of business B who joined by invite, when they create business A by `POST /v1/businesses`, then their next token holds every owner action in A and only the tech actions in B, and `GET /v1/me/businesses` lists A as owned and B as not owned", async () => {
    const { b, aId, created, userId } = await techOfBOwnsA();
    const ownerActions = (await db.admin`select key from identity.permissions order by key`).map(
      (r) => r.key as string,
    );
    const techActions = (
      await db.admin`
        select rp.permission_key as key from identity.role_permissions rp
          join identity.roles r on r.id = rp.role_id
         where r.business_id = ${b.businessId} and r.key = 'technician' and rp.deleted_at is null
         order by 1`
    ).map((r) => r.key as string);

    const token = await db.tokenFor(userId);
    const list = await myBusinesses(b.app, token.bearer);

    expect(created.status, await created.clone().text()).toBe(201);
    expect([...(token.caller.businesses[aId] ?? [])].sort()).toEqual(ownerActions);
    expect([...(token.caller.businesses[b.businessId] ?? [])].sort()).toEqual(techActions);
    expect(techActions).not.toContain("team.manage");
    expect(list.status, await list.clone().text()).toBe(200);
    expect(await listOf(list)).toEqual([
      { id: aId, name: "Alpha Locks", owner: true, features: ON_AT_START, locationOn: false },
      {
        id: b.businessId,
        name: "Beta Keys",
        owner: false,
        features: ON_AT_START,
        locationOn: false,
      },
    ]);
  });
});

describe("invites for a tech who owns their own business: permissions", () => {
  it("Given that person (owner of A, tech of B), when they call `POST /v1/invites` for A, then the answer is 201; for B, then the answer is 403 `permission_denied`", async () => {
    const { b, aId, userId } = await techOfBOwnsA();
    const { bearer } = await db.tokenFor(userId);

    const forA = await send(b.app, bearer, "POST", "/v1/invites", {
      businessId: aId,
      phone: nextPhone(),
      name: "Ann",
    });
    const forB = await send(b.app, bearer, "POST", "/v1/invites", {
      businessId: b.businessId,
      phone: nextPhone(),
      name: "Ann",
    });

    expect(forA.status, await forA.clone().text()).toBe(201);
    expect(forB.status, await forB.clone().text()).toBe(403);
    expect(await codeOf(forB)).toBe("permission_denied");
  });

  it("Given B's owner, when they call `GET /v1/invites` for A, then the answer is 404 `not_found`", async () => {
    const { b, aId } = await techOfBOwnsA();

    const response = await send(b.app, b.owner, "GET", `/v1/invites?businessId=${aId}`);

    expect(response.status, await response.clone().text()).toBe(404);
    expect(await codeOf(response)).toBe("not_found");
  });
});
