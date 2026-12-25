// B597 acceptance on a real database: who reads the saved tax rate, checked live.
// Spec: agent-os/specs/2026-12-24-0643-phone-estimates ("API: the saved tax rate").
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

type App = ReturnType<TestDb["app"]>;

let phoneCount = 0;
const nextPhone = () => `+1512597${String(1950 + phoneCount++).padStart(4, "0")}`;

const send = async (app: App, bearer: string, method: string, path: string, body?: unknown) =>
  app.request(path, {
    method,
    headers: { "content-type": "application/json", authorization: `Bearer ${bearer}` },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

/** An owner who made a business through the API; `rate` is saved on it when given. */
async function shop(rate?: number) {
  const app = db.app();
  const ownerId = await db.signUp(nextPhone());
  const first = await db.tokenFor(ownerId);
  const businessId = randomUUID();
  const created = await send(app, first.bearer, "POST", "/v1/businesses", {
    id: businessId,
    name: "Bright Home Services",
    timeZone: "America/Chicago",
    tradePack: "locksmith",
  });
  expect(created.status).toBe(201);
  const { bearer: owner } = await db.tokenFor(ownerId);
  const path = `/v1/businesses/${businessId}`;
  if (rate !== undefined) {
    const saved = await send(app, owner, "PATCH", path, { taxBasisPoints: rate });
    expect(saved.status, await saved.clone().text()).toBe(200);
  }
  return { app, businessId, owner, path };
}
type Shop = Awaited<ReturnType<typeof shop>>;

/** A person who joined the shop as a tech by invite. */
async function techOf(s: Shop) {
  const phone = nextPhone();
  const userId = await db.signUp(phone);
  const invite = await send(s.app, s.owner, "POST", "/v1/invites", {
    businessId: s.businessId,
    phone,
    name: "Ann",
  });
  expect(invite.status).toBe(201);
  const { token } = (await invite.json()) as { token: string };
  const { bearer } = await db.tokenFor(userId);
  const joined = await send(s.app, bearer, "POST", "/v1/invites/join", { token });
  expect(joined.status).toBe(200);
  return { userId, bearer: (await db.tokenFor(userId)).bearer };
}

const rateOf = async (s: Shop, bearer: string) => {
  const response = await send(s.app, bearer, "GET", `${s.path}/tax-rate`);
  return { status: response.status, body: (await response.json()) as unknown };
};
const refused = async (s: Shop, bearer: string) => {
  const { status, body } = await rateOf(s, bearer);
  const { code, message } = (body as Partial<ApiError>).error ?? {};
  return { status, code, isRoute: message !== "No such route" };
};
const NOT_FOUND = { status: 404, code: "not_found", isRoute: true };

describe("the saved tax rate on a real database (B597)", () => {
  it.each([825, 0])(
    "Given a business with a rate of %s, when its tech or its owner asks `getBusinessTaxRate`, then the answer is that rate",
    async (rate) => {
      const s = await shop(rate);
      const tech = await techOf(s);

      const answers = [await rateOf(s, tech.bearer), await rateOf(s, s.owner)];

      const good = { status: 200, body: { taxBasisPoints: rate } };
      expect(answers).toEqual([good, good]);
    },
  );

  it("Given a business with no rate, when a tech asks, then the answer is `{ taxBasisPoints: null }`", async () => {
    const s = await shop();
    const tech = await techOf(s);

    const answer = await rateOf(s, tech.bearer);

    expect(answer).toEqual({ status: 200, body: { taxBasisPoints: null } });
  });

  it("Given a member who lost `job.close` after the token was issued, when they ask, then they get 403 `permission_denied` (checked live)", async () => {
    const s = await shop(825);
    const tech = await techOf(s);
    const before = await rateOf(s, tech.bearer);
    await db.admin`
      delete from identity.role_permissions p using identity.memberships m
       where m.business_id = ${s.businessId} and m.user_id = ${tech.userId}
         and p.role_id = m.role_id and p.permission_key = 'job.close'`;

    const oldToken = await refused(s, tech.bearer);
    const newToken = await refused(s, (await db.tokenFor(tech.userId)).bearer);

    expect(before.status).toBe(200);
    expect(oldToken).toMatchObject({ status: 403, code: "permission_denied" });
    expect(newToken).toMatchObject({ status: 403, code: "permission_denied" });
  });

  // Someone in no business: the database's own answer is in supabase/tests/tech_reads_tax_rate.sql. A token with
  // no business stops at the API's gate before it (403 `no_business`, as on every route).
  it("Given a tech of business B or a disabled member of A, when they ask for A, then they get 404 `not_found`", async () => {
    const a = await shop(825);
    const other = await techOf(await shop(700));
    const disabled = await techOf(a);
    const off = await send(a.app, a.owner, "POST", "/v1/members/disable", {
      businessId: a.businessId,
      userId: disabled.userId,
    });
    expect(off.status).toBe(200);

    const ofB = await refused(a, other.bearer);
    const gone = await refused(a, disabled.bearer);

    expect([ofB, gone]).toEqual([NOT_FOUND, NOT_FOUND]);
  });

  it("Given a removed business, when its tech or owner asks, then they get 404 `not_found`", async () => {
    const s = await shop(825);
    const tech = await techOf(s);
    await db.admin`update identity.businesses set deleted_at = now() where id = ${s.businessId}`;

    const answers = [await refused(s, tech.bearer), await refused(s, s.owner)];

    expect(answers).toEqual([NOT_FOUND, NOT_FOUND]);
  });

  it("Given a tech, when they ask `getBusinessDetails`, then it is still 403, though they read the rate", async () => {
    const s = await shop(825);
    const tech = await techOf(s);

    const rate = await rateOf(s, tech.bearer);
    const details = await send(s.app, tech.bearer, "GET", s.path);

    expect(rate).toEqual({ status: 200, body: { taxBasisPoints: 825 } });
    expect(details.status).toBe(403);
  });
});
