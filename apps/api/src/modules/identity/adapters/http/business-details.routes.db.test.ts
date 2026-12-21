// B195 acceptance on a real database: the settle-up day is saved in identity.businesses, audited,
// moves nothing in the ledger, and History months answer it for every member.
// Spec: agent-os/specs/2026-12-21-0630-settle-up-day
import { randomUUID } from "node:crypto";
import type { ApiError, BusinessDetails, HistoryMonths } from "@jovi/shared";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { startTestDb, type TestDb } from "../../../../platform/testing";

let db: TestDb;

beforeAll(async () => {
  db = await startTestDb();
}, 60_000);

afterAll(async () => {
  await db?.stop();
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  // Monday, Dec 21, 2026, 10:00 in New York.
  vi.setSystemTime(new Date("2026-12-21T15:00:00Z"));
});

afterEach(() => {
  vi.useRealTimers();
});

type App = ReturnType<TestDb["app"]>;

let phoneCount = 0;
const nextPhone = () => `+1512559${String(1950 + phoneCount++).padStart(4, "0")}`;

const send = async (app: App, bearer: string, method: string, path: string, body?: unknown) =>
  app.request(path, {
    method,
    headers: { "content-type": "application/json", authorization: `Bearer ${bearer}` },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

const codeOf = async (response: Response) =>
  ((await response.clone().json()) as ApiError).error.code;

const businessOf = async (response: Response) =>
  ((await response.clone().json()) as { business: BusinessDetails }).business;

/** An owner who made a business through the API, with a token that holds it. */
async function shop() {
  const app = db.app();
  const ownerId = await db.signUp(nextPhone());
  const first = await db.tokenFor(ownerId);
  const businessId = randomUUID();
  const created = await send(app, first.bearer, "POST", "/v1/businesses", {
    id: businessId,
    name: "Key Pro",
    timeZone: "America/New_York",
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
    patch: (body: unknown) => send(app, owner, "PATCH", path, body),
    history: (bearer: string = owner) =>
      send(app, bearer, "GET", `/v1/history/months?businessId=${businessId}`),
  };
}
type Shop = Awaited<ReturnType<typeof shop>>;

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

const savedWeekday = async (businessId: string) =>
  (
    await db.admin`
      select settle_up_weekday from identity.businesses where id = ${businessId}`
  )[0]?.settle_up_weekday as number;

const weekdayAudits = (businessId: string) => db.admin`
  select before ->> 'settle_up_weekday' as before_day, after ->> 'settle_up_weekday' as after_day
    from audit.log
   where business_id = ${businessId} and action = 'identity.businesses.update'
     and 'settle_up_weekday' = any (changed_columns)`;

/** Every ledger row of the business, as text, to see nothing moved. */
const ledgerOf = async (businessId: string) => ({
  entries: await db.admin`
    select to_jsonb(e)::text as row from ledger.entries e
     where business_id = ${businessId} order by id`,
  settlements: await db.admin`
    select to_jsonb(s)::text as row from ledger.settlements s
     where business_id = ${businessId} order by id`,
  settled: await db.admin`
    select to_jsonb(se)::text as row from ledger.settlement_entries se
     where business_id = ${businessId}`,
});

describe("settle-up day on a real database (B195)", () => {
  it('Given a new business, when the owner reads its details, then `settleUp` is `{ weekday: 5, nextOn: "2026-12-25" }`', async () => {
    const s = await shop();

    const response = await s.get();

    expect(response.status).toBe(200);
    expect((await businessOf(response)).settleUp).toEqual({ weekday: 5, nextOn: "2026-12-25" });
    expect(await savedWeekday(s.businessId)).toBe(5);
  });

  it('Given the owner sends `{ settleUpWeekday: 1 }`, when it saves, then the answer is 200 with the whole business, `settleUp` `{ weekday: 1, nextOn: "2026-12-21" }`, and the other fields unchanged', async () => {
    const s = await shop();
    const before = await businessOf(await s.get());

    const response = await s.patch({ settleUpWeekday: 1 });
    const after = await businessOf(await s.get());

    expect(response.status).toBe(200);
    expect(await businessOf(response)).toEqual({
      ...before,
      settleUp: { weekday: 1, nextOn: "2026-12-21" },
    });
    expect(after).toEqual(await businessOf(response));
    expect(await savedWeekday(s.businessId)).toBe(1);
  });

  it('Given `settleUpWeekday` is 7, -1, 2.5 or "fri", when the owner sends it, then the answer is 400 `validation_failed` and nothing is saved', async () => {
    const s = await shop();

    const statuses = [];
    for (const settleUpWeekday of [7, -1, 2.5, "fri"]) {
      const response = await s.patch({ settleUpWeekday });
      statuses.push([response.status, await codeOf(response)]);
    }

    expect(statuses).toEqual(Array(4).fill([400, "validation_failed"]));
    expect(await savedWeekday(s.businessId)).toBe(5);
  });

  it("Given the day changes from 5 to 1, when it saves, then past settlements, balances and ledger lines are unchanged and no settlement is created (closing stays manual)", async () => {
    const s = await shop();
    const before = await ledgerOf(s.businessId);

    const response = await s.patch({ settleUpWeekday: 1 });

    expect(response.status).toBe(200);
    expect(await savedWeekday(s.businessId)).toBe(1);
    expect(await ledgerOf(s.businessId)).toEqual(before);
  });

  it("Given the day changes from 5 to 1, when it saves, then the audit log has one row with old 5 and new 1; sending 1 again writes no audit row", async () => {
    const s = await shop();

    const first = await s.patch({ settleUpWeekday: 1 });
    const again = await s.patch({ settleUpWeekday: 1 });
    const rows = await weekdayAudits(s.businessId);

    expect([first.status, again.status]).toEqual([200, 200]);
    expect(rows.map((row) => [row.before_day, row.after_day])).toEqual([["5", "1"]]);
  });

  it('Given business A\'s day is Monday, when anyone in business A reads History months, then the answer has `settleUp` `{ weekday: 1, nextOn: "2026-12-21" }`, for the owner and for a tech alike', async () => {
    const s = await shop();
    const tech = await techOf(s);
    expect((await s.patch({ settleUpWeekday: 1 })).status).toBe(200);

    const owner = await s.history();
    const techs = await s.history(tech);

    expect([owner.status, techs.status]).toEqual([200, 200]);
    expect(((await owner.json()) as HistoryMonths).settleUp).toEqual({
      weekday: 1,
      nextOn: "2026-12-21",
    });
    expect(((await techs.json()) as HistoryMonths).settleUp).toEqual({
      weekday: 1,
      nextOn: "2026-12-21",
    });
  });
});

describe("settle-up day permissions on a real database (B195)", () => {
  it("Given a tech or dispatcher of business A, when they send `settleUpWeekday`, then they get 403 `permission_denied` and the day is unchanged", async () => {
    const s = await shop();
    const tech = await techOf(s);

    const response = await send(s.app, tech, "PATCH", `/v1/businesses/${s.businessId}`, {
      settleUpWeekday: 1,
    });

    expect(response.status).toBe(403);
    expect(await codeOf(response)).toBe("permission_denied");
    expect(await savedWeekday(s.businessId)).toBe(5);
  });

  it("Given the owner of business B, when they read or change business A's settle-up day, then they get 404 `not_found`", async () => {
    const a = await shop();
    const b = await shop();
    const path = `/v1/businesses/${a.businessId}`;

    const read = await send(b.app, b.owner, "GET", path);
    const change = await send(b.app, b.owner, "PATCH", path, { settleUpWeekday: 1 });

    expect([read.status, change.status]).toEqual([404, 404]);
    expect([await codeOf(read), await codeOf(change)]).toEqual(["not_found", "not_found"]);
    expect(await savedWeekday(a.businessId)).toBe(5);
  });

  it("Given a tech of business B, when they read business A's History months, then they get 404 and no settle-up day of A", async () => {
    const a = await shop();
    const b = await shop();
    const techB = await techOf(b);
    expect((await a.patch({ settleUpWeekday: 1 })).status).toBe(200);

    const own = await b.history(techB);
    const other = await a.history(techB);

    expect(((await own.json()) as HistoryMonths).settleUp).toEqual({
      weekday: 5,
      nextOn: "2026-12-25",
    });
    expect(other.status).toBe(404);
    expect(await other.text()).not.toContain("settleUp");
  });
});
