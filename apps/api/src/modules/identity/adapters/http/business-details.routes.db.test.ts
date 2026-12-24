// B195 acceptance on a real database: the settle-up day is saved in identity.businesses, audited,
// moves nothing in the ledger, and History months answer it for every member.
// Spec: agent-os/specs/2026-12-21-0630-settle-up-day
import { randomUUID } from "node:crypto";
import {
  type ApiError,
  type BusinessDetails,
  type GetStarted,
  getStartedStepKeys,
  type HistoryMonths,
} from "@jovi/shared";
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

// Spec: agent-os/specs/2026-12-23-2030-business-keeps-trade (B537)
describe("works alone on a real database (B537)", () => {
  const savedAlone = async (businessId: string) =>
    (await db.admin`select works_alone from identity.businesses where id = ${businessId}`)[0]
      ?.works_alone as boolean | null;
  const aloneAudits = async (businessId: string) => [
    ...(await db.admin`
      select actor_user_id, after ->> 'works_alone' as after_alone from audit.log
       where business_id = ${businessId} and table_name = 'identity.businesses'
         and 'works_alone' = any (changed_columns) and action = 'identity.businesses.update'`),
  ];
  /** Each kind of answer with its code. */
  const refusal = async (response: Response) => [response.status, await codeOf(response)];
  const needed = (s: Shop, businessId = s.businessId) =>
    send(s.app, s.owner, "GET", `/v1/get-started?businessId=${businessId}&steps=needed`);

  it("Given a new business, when its details are read, then `worksAlone` is left out; given the owner sends `worksAlone` true, then the answer and the next read have true; the same with false", async () => {
    const s = await shop();
    const fresh = await businessOf(await s.get());

    const seen = [];
    for (const worksAlone of [true, false]) {
      const answer = await businessOf(await s.patch({ worksAlone }));
      seen.push(answer.worksAlone, (await businessOf(await s.get())).worksAlone);
    }

    expect(fresh).not.toHaveProperty("worksAlone");
    expect(seen).toEqual([true, true, false, false]);
  });

  it("Given a business that is alone, when only the name is sent, then `worksAlone` stays; when only `worksAlone` is sent, then the name, phone, address and split stay", async () => {
    const s = await shop();
    const splitOf = async () =>
      (await send(s.app, s.owner, "GET", `/v1/businesses/${s.businessId}/split`)).json();
    const address = {
      street: "100 Main St",
      unit: null,
      city: "Dallas",
      region: "TX",
      postalCode: "75201",
      country: "US",
    };
    await s.patch({ worksAlone: true, phone: "+12145550106", address });
    const split = await splitOf();

    const renamed = await businessOf(await s.patch({ name: "Lock Pro" }));
    const changed = await businessOf(await s.patch({ worksAlone: false }));

    expect(renamed).toMatchObject({ name: "Lock Pro", worksAlone: true });
    expect(changed).toEqual({ ...renamed, worksAlone: false });
    expect(changed).toMatchObject({ phone: "+12145550106", address });
    expect(await splitOf()).toEqual(split);
  });

  it("Given `worksAlone` changes, then the audit log has one row for `identity.businesses` with the owner as actor; when it is sent again, then the answer is the same and no second audit row is written", async () => {
    const s = await shop();

    const first = await s.patch({ worksAlone: true });
    const again = await s.patch({ worksAlone: true });

    expect([first.status, again.status]).toEqual([200, 200]);
    expect((await businessOf(first)).worksAlone).toBe(true);
    expect(await again.json()).toEqual(await first.json());
    expect(await aloneAudits(s.businessId)).toEqual([
      { actor_user_id: s.ownerId, after_alone: "true" },
    ]);
  });

  it("Given a business that is alone, when a tech is invited or joins, then `worksAlone` is still true, and get started has all 5 steps again", async () => {
    const s = await shop();
    await s.patch({ worksAlone: true });
    const keysOf = async () =>
      ((await (await needed(s)).json()) as GetStarted).steps.map((step) => step.key);
    const before = await keysOf();

    await techOf(s);

    expect((await businessOf(await s.get())).worksAlone).toBe(true);
    expect(before).toEqual(["job_types_and_split", "create_job", "close_job"]);
    expect(await keysOf()).toEqual([...getStartedStepKeys]);
  });

  it("Given a tech of business A, or the owner who lost `business.manage` after the token was issued, when they send `worksAlone` or read with `steps=needed`, then they get 403 and nothing is saved", async () => {
    const s = await shop();
    const tech = await techOf(s);
    const path = `/v1/businesses/${s.businessId}`;
    const saved = await s.patch({ worksAlone: true });

    const techs = [
      await refusal(await send(s.app, tech, "PATCH", path, { worksAlone: false })),
      await refusal(await needed({ ...s, owner: tech })),
    ];
    await db.admin`
      update identity.role_permissions set deleted_at = now()
       where business_id = ${s.businessId} and permission_key = 'business.manage'`;
    const owners = [
      await refusal(await s.patch({ worksAlone: false })),
      await refusal(await needed(s)),
    ];

    expect(saved.status).toBe(200);
    expect([...techs, ...owners]).toEqual(Array(4).fill([403, "permission_denied"]));
    expect(await savedAlone(s.businessId)).toBe(true);
  });

  it("Given the owner of business B, when they do either for business A, then they get 404 `not_found` and A is unchanged", async () => {
    const a = await shop();
    const b = await shop();
    await a.patch({ worksAlone: true });

    const change = await send(b.app, b.owner, "PATCH", `/v1/businesses/${a.businessId}`, {
      worksAlone: false,
    });
    const read = await needed(b, a.businessId);

    expect([await refusal(change), await refusal(read)]).toEqual(Array(2).fill([404, "not_found"]));
    expect(await savedAlone(a.businessId)).toBe(true);
  });
});

// Spec: agent-os/specs/2026-12-24-0350-saved-tax-rate (B487)
describe("saved tax rate on a real database (B487)", () => {
  const savedRate = async (businessId: string) =>
    (
      await db.admin`
        select tax_basis_points from identity.businesses where id = ${businessId}`
    )[0]?.tax_basis_points as number | null;
  const refusal = async (response: Response) => [response.status, await codeOf(response)];
  /** The answer's rate and the next read's. */
  const saveRate = async (s: Shop, taxBasisPoints: number | null) => {
    const answer = await s.patch({ taxBasisPoints });
    expect(answer.status, await answer.clone().text()).toBe(200);
    return [await businessOf(answer), await businessOf(await s.get())];
  };

  it("Given a business with no rate, when its details are read, then `taxBasisPoints` is left out", async () => {
    const s = await shop();

    const read = await businessOf(await s.get());

    expect(read).not.toHaveProperty("taxBasisPoints");
    expect(await savedRate(s.businessId)).toBeNull();
  });

  it("Given the owner sends `taxBasisPoints` 825, then the answer and the next read have 825; the same with 0 and 10000", async () => {
    const s = await shop();

    const seen = [];
    for (const points of [825, 0, 10_000]) {
      seen.push((await saveRate(s, points)).map((one) => one?.taxBasisPoints));
    }

    expect(seen).toEqual([
      [825, 825],
      [0, 0],
      [10_000, 10_000],
    ]);
  });

  it("Given a saved rate, when null is sent, then the answer and the next read leave it out", async () => {
    const s = await shop();
    const [saved] = await saveRate(s, 825);

    const cleared = await saveRate(s, null);

    expect(saved?.taxBasisPoints).toBe(825);
    for (const one of cleared) expect(one).not.toHaveProperty("taxBasisPoints");
    expect(await savedRate(s.businessId)).toBeNull();
  });

  it("Given a saved rate, when only the name is sent, then the rate stays; when only the rate is sent, then the name, phone, address and settle-up day stay", async () => {
    const s = await shop();
    const address = {
      street: "100 Main St",
      unit: null,
      city: "Dallas",
      region: "TX",
      postalCode: "75201",
      country: "US",
    };
    await s.patch({ phone: "+12145550106", address, settleUpWeekday: 1, taxBasisPoints: 825 });

    const renamed = await businessOf(await s.patch({ name: "Lock Pro" }));
    const [changed] = await saveRate(s, 700);

    expect(renamed).toMatchObject({ name: "Lock Pro", taxBasisPoints: 825 });
    expect(changed).toEqual({ ...renamed, taxBasisPoints: 700 });
    expect(changed).toMatchObject({
      phone: "+12145550106",
      address,
      settleUp: { weekday: 1 },
    });
  });

  it('Given `taxBasisPoints` is -1, 10001, 8.25 or "825", when it is sent, then the answer is 400 `validation_failed` and nothing is saved', async () => {
    const s = await shop();
    await saveRate(s, 825);

    const answers = [];
    for (const taxBasisPoints of [-1, 10_001, 8.25, "825"]) {
      answers.push(await refusal(await s.patch({ name: "Lock Pro", taxBasisPoints })));
    }

    expect(answers).toEqual(Array(4).fill([400, "validation_failed"]));
    expect(await savedRate(s.businessId)).toBe(825);
    expect((await businessOf(await s.get())).name).toBe("Key Pro");
  });

  it("Given a tech or dispatcher of business A (no `business.manage`), when they send `taxBasisPoints`, then they get 403 `permission_denied` and nothing is saved", async () => {
    const s = await shop();
    const tech = await techOf(s);
    await saveRate(s, 825);
    const path = `/v1/businesses/${s.businessId}`;
    const attempt = async () =>
      refusal(await send(s.app, tech, "PATCH", path, { taxBasisPoints: 500 }));

    const asTech = await attempt();
    // The same person, now with what a dispatcher may do.
    await db.admin`
      insert into identity.role_permissions (business_id, role_id, permission_key)
      select r.business_id, r.id, k
        from identity.roles r, unnest(array['job.create', 'job.assign', 'job.view_all']) k
       where r.business_id = ${s.businessId} and r.key = 'technician'
      on conflict do nothing`;
    const asDispatcher = await attempt();

    expect([asTech, asDispatcher]).toEqual(Array(2).fill([403, "permission_denied"]));
    expect(await savedRate(s.businessId)).toBe(825);
  });

  it("Given the owner lost `business.manage` after the token was issued, when they send it, then they get 403 (checked live)", async () => {
    const s = await shop();
    await saveRate(s, 825);
    await db.admin`
      update identity.role_permissions set deleted_at = now()
       where business_id = ${s.businessId} and permission_key = 'business.manage'`;

    const answer = await refusal(await s.patch({ taxBasisPoints: 500 }));

    expect(answer).toEqual([403, "permission_denied"]);
    expect(await savedRate(s.businessId)).toBe(825);
  });

  it("Given the owner of business B, when they send it for business A, then they get 404 `not_found` and A is unchanged", async () => {
    const a = await shop();
    const b = await shop();
    await saveRate(a, 825);

    const answer = await refusal(
      await send(b.app, b.owner, "PATCH", `/v1/businesses/${a.businessId}`, {
        taxBasisPoints: 500,
      }),
    );

    expect(answer).toEqual([404, "not_found"]);
    expect(await savedRate(a.businessId)).toBe(825);
  });
});
