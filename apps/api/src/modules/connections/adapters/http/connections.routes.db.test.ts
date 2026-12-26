// Connected accounts on a real database, through the real routes, with one made-up app for each way to
// connect. Spec: agent-os/specs/2026-12-26-2100-integration-base
import { randomUUID } from "node:crypto";
import type postgres from "postgres";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { AccessGone, ConnectRefused } from "../../../../platform/connect-failure";
import { startTestDb, type TestDb } from "../../../../platform/testing";
import type { AppEntry, GrantedAccess } from "../../index";

const KEY = `k1:${"a".repeat(40)}`;
const NEW_KEY = `k2:${"b".repeat(40)}`;
const soon = (ms: number) => new Date(Date.now() + ms).toISOString();
const HOUR = 3_600_000;

let db: TestDb;
let phone = 5125551000;

/** What the made-up apps do next; reset before each test. */
let vendor: {
  account: string;
  label: string;
  expiresAt: string | null;
  refuse: boolean;
  down: boolean;
  gone: boolean;
  renewals: number;
  revoked: string[];
  checks: number;
  renewDelayMs: number;
  exchangeDelayMs: number;
};

const settings = z.strictObject({ calendar: z.string().optional() }) as z.ZodType<
  Record<string, string>
>;

const checkUp = () => {
  if (vendor.down) throw new Error("timeout");
};

const calendar: AppEntry = {
  id: "made_up_calendar",
  name: "Made-up Calendar",
  group: "calendar",
  account: "person",
  does: "both",
  settings,
  sharedAddress: false,
  connector: {
    connectBy: "sign_in",
    signInUrl: ({ state, challenge, returnUrl }) =>
      `https://calendar.invalid/sign-in?${new URLSearchParams({ state, challenge, returnUrl })}`,
    exchange: async ({ code, verifier }) => {
      await new Promise((done) => setTimeout(done, vendor.exchangeDelayMs));
      checkUp();
      if (vendor.refuse || !verifier) throw new ConnectRefused();
      return {
        secret: { access: `access-${code}`, renewal: "renewal-0" },
        expiresAt: vendor.expiresAt,
        vendorAccountId: vendor.account,
        label: "dana@example.com",
        scopes: ["events"],
      };
    },
    renew: async (secret): Promise<GrantedAccess> => {
      await new Promise((done) => setTimeout(done, vendor.renewDelayMs));
      checkUp();
      if (vendor.gone) throw new AccessGone();
      vendor.renewals += 1;
      expect(secret.renewal).toBe(`renewal-${vendor.renewals - 1}`);
      return {
        secret: { access: `renewed-${vendor.renewals}`, renewal: `renewal-${vendor.renewals}` },
        expiresAt: soon(HOUR),
      };
    },
    revoke: async (secret) => {
      checkUp();
      vendor.revoked.push(secret.access);
    },
  },
};

const keyApp = (
  id: string,
  connectBy: "key" | "user_and_password",
  sharedAddress: boolean,
): AppEntry => ({
  id,
  name: id,
  group: connectBy === "key" ? "phone" : "calendar",
  account: "business",
  does: "sends",
  settings,
  sharedAddress,
  connector: {
    connectBy,
    check: async ({ key, user }) => {
      vendor.checks += 1;
      checkUp();
      if (vendor.refuse) throw new ConnectRefused();
      return {
        secret: { access: key, user },
        expiresAt: null,
        vendorAccountId: vendor.account,
        label: vendor.label,
        scopes: [],
      };
    },
  },
});
const phoneApp = keyApp("made_up_phone", "key", true);
const paidApp: AppEntry = { ...keyApp("made_up_paid", "key", false), feature: "photos" };
const passwordApp = keyApp("made_up_password", "user_and_password", false);
/** A business's account, reached by a sign in, and only in a plan with photos. */
const booksApp: AppEntry = {
  ...calendar,
  id: "made_up_books",
  group: "accounting",
  account: "business",
  feature: "photos",
};
const all = [calendar, phoneApp, paidApp, passwordApp, booksApp];

beforeAll(async () => {
  db = await startTestDb();
}, 120_000);
afterAll(async () => {
  await db?.stop();
});
beforeEach(() => {
  vendor = {
    account: `acct-${randomUUID()}`,
    label: "+1 512 555 0100",
    expiresAt: soon(HOUR),
    refuse: false,
    down: false,
    gone: false,
    renewals: 0,
    revoked: [],
    checks: 0,
    renewDelayMs: 0,
    exchangeDelayMs: 0,
  };
});

const makeApp = (options: { apps?: AppEntry[]; key?: string; off?: string[] } = {}) =>
  db.app({
    db: db.openDb(4),
    connectedApps: options.apps ?? all,
    connectionsKey: options.key ?? KEY,
    integrationsOff: options.off ?? [],
    // Two calls wait for one renewal: that takes real time here.
    sleep: (ms) => new Promise((done) => setTimeout(done, ms)),
  });
type App = ReturnType<typeof makeApp>;

interface Person {
  userId: string;
  businessId: string;
  call(app: App, method: string, path: string, body?: unknown): Promise<Response>;
}

async function person(businessId: string, userId: string): Promise<Person> {
  const { bearer } = await db.tokenFor(userId);
  return {
    userId,
    businessId,
    call: async (app, method, path, body) =>
      app.request(`/v1/businesses/${businessId}${path}`, {
        method,
        headers: { authorization: `Bearer ${bearer}`, "content-type": "application/json" },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      }),
  };
}

async function newPhoneUser() {
  phone += 1;
  return db.signUp(`+1${phone}`);
}

async function owner(): Promise<Person> {
  const userId = await newPhoneUser();
  const businessId = randomUUID();
  const { bearer } = await db.tokenFor(userId);
  const created = await db.app().request("/v1/businesses", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${bearer}` },
    body: JSON.stringify({
      id: businessId,
      name: "Lone Star Locks",
      timeZone: "America/Chicago",
      tradePack: "locksmith",
    }),
  });
  expect(created.status).toBe(201);
  return person(businessId, userId);
}

async function tech(of: Person): Promise<Person> {
  const userId = await newPhoneUser();
  await db.admin`insert into identity.memberships (business_id, user_id, role_id)
    select ${of.businessId}, ${userId}, r.id from identity.roles r
     where r.business_id = ${of.businessId} and r.key = 'technician'`;
  return person(of.businessId, userId);
}

const json = (response: Response): Promise<unknown> => response.json();
const codeOf = async (response: Response) =>
  ((await json(response)) as { error: { code: string } }).error.code;

async function startState(who: Person, app: App) {
  const started = await who.call(app, "POST", "/integrations/made_up_calendar/start");
  expect(started.status).toBe(200);
  const url = new URL(((await json(started)) as { url: string }).url);
  return url.searchParams.get("state") ?? "";
}
const finish = (who: Person, app: App, state: string) =>
  who.call(app, "POST", "/integrations/made_up_calendar/finish", { state, code: "c1" });

const idOf = async (response: Response) => {
  expect(response.status).toBe(201);
  return ((await json(response)) as { connection: { id: string } }).connection.id;
};
const signIn = async (who: Person, app: App) =>
  idOf(await finish(who, app, await startState(who, app)));
const connectKey = (who: Person, app: App, appId = "made_up_phone") =>
  who.call(app, "POST", `/integrations/${appId}/connect`, { key: "pasted-key" });

const row = async (id: string) => {
  const [found] = await db.admin`select * from connections.connections where id = ${id}`;
  return found as Record<string, unknown>;
};
const events = async (businessId: string) =>
  (
    await db.admin`select name, payload from platform.outbox
      where business_id = ${businessId} and name like 'Connection%' order by created_at`
  ).map(({ name }) => name as string);

describe("the list of apps", () => {
  it("Given apps that connect in each of the three ways, when an owner asks for the list, then each has its name, group, what it does and its connections", async () => {
    const [app, who] = [makeApp(), await owner()];
    const id = await idOf(await connectKey(who, app));
    const answer = await json(await who.call(app, "GET", "/integrations"));
    expect(answer).toMatchObject({
      integrations: [
        {
          id: "made_up_calendar",
          name: "Made-up Calendar",
          group: "calendar",
          account: "person",
          connectBy: "sign_in",
          does: "both",
          connections: [],
        },
        {
          id: "made_up_phone",
          connectBy: "key",
          connections: [{ id, status: "active", accountLabel: "+1 512 555 0100", settings: {} }],
        },
        { id: "made_up_paid" },
        { id: "made_up_password", connectBy: "user_and_password" },
        { id: "made_up_books", connectBy: "sign_in" },
      ],
    });
    expect(JSON.stringify(answer)).not.toContain("pasted-key");
  });

  it("Given a technician, when they ask, then only apps for a person's own account are there, and a business's app or connection answers 404 to everything", async () => {
    const [app, boss] = [makeApp(), await owner()];
    const id = await idOf(await connectKey(boss, app));
    const who = await tech(boss);
    const { integrations } = (await json(await who.call(app, "GET", "/integrations"))) as {
      integrations: { id: string }[];
    };
    expect(integrations.map(({ id }) => id)).toEqual(["made_up_calendar"]);
    const books = "/integrations/made_up_books";
    for (const response of [
      await connectKey(who, app),
      await who.call(app, "POST", `${books}/start`),
      await who.call(app, "POST", `${books}/finish`, { state: "s", code: "c" }),
      await who.call(app, "PATCH", `/connections/${id}`, { settings: {} }),
      await who.call(app, "DELETE", `/connections/${id}`),
    ]) {
      expect(response.status).toBe(404);
    }
    expect((await row(id)).status).toBe("active");
    expect(vendor.checks).toBe(1);
  });

  it("Given an app switched off, no key set, or an unknown app, when it is listed or started, then it is not there and the answer is 404", async () => {
    const who = await owner();
    const off = makeApp({ off: ["made_up_calendar"] });
    expect(JSON.stringify(await json(await who.call(off, "GET", "/integrations")))).not.toContain(
      "made_up_calendar",
    );
    expect((await who.call(off, "POST", "/integrations/made_up_calendar/start")).status).toBe(404);
    expect((await who.call(off, "POST", "/integrations/nothing_here/start")).status).toBe(404);
    const noKey = db.app({ db: db.openDb(1), connectedApps: all });
    expect(await json(await who.call(noKey, "GET", "/integrations"))).toEqual({ integrations: [] });
  });

  it("Given an app that needs a plan feature the business doesn't have, when it is started or a key is pasted, then 403 `feature_off` and the vendor is not called", async () => {
    const [app, who] = [makeApp(), await owner()];
    await db.admin`insert into billing.business_features (business_id, feature, kind, is_on)
      select ${who.businessId}, f.key, f.kind, false from billing.features f where f.key = 'photos'`;
    for (const refused of [
      await connectKey(who, app, "made_up_paid"),
      await who.call(app, "POST", "/integrations/made_up_books/start"),
    ]) {
      expect(refused.status).toBe(403);
      expect(await codeOf(refused)).toBe("feature_off");
    }
    expect(vendor.checks).toBe(0);
  });

  it("another business's owner gets 404 everywhere", async () => {
    const [app, who, other] = [makeApp(), await owner(), await owner()];
    const id = await idOf(await connectKey(who, app));
    const { bearer } = await db.tokenFor(other.userId);
    const list = await app.request(`/v1/businesses/${who.businessId}/integrations`, {
      headers: { authorization: `Bearer ${bearer}` },
    });
    expect(list.status).toBe(404);
    expect((await other.call(app, "DELETE", `/connections/${id}`)).status).toBe(404);
    expect((await other.call(app, "PATCH", `/connections/${id}`, { settings: {} })).status).toBe(
      404,
    );
  });
});

describe("connecting", () => {
  it("Given an owner, when they start and finish a sign in, then the connection is active and the answer has no secret", async () => {
    const [app, who] = [makeApp(), await owner()];
    const done = await finish(who, app, await startState(who, app));
    expect(done.status).toBe(201);
    const text = await done.text();
    expect(JSON.parse(text)).toMatchObject({
      connection: { app: "made_up_calendar", status: "active", accountLabel: "dana@example.com" },
    });
    expect(text).not.toMatch(/access-c1|renewal-0|v1\./);
    expect(await events(who.businessId)).toEqual(["ConnectionReady"]);
  });

  it("Given a sign in started by one person, when another person finishes it, then 409 `connect_expired` and nothing is saved", async () => {
    const [app, who] = [makeApp(), await owner()];
    const other = await tech(who);
    const refused = await finish(other, app, await startState(who, app));
    expect(refused.status).toBe(409);
    expect(await codeOf(refused)).toBe("connect_expired");
    const saved =
      await db.admin`select 1 from connections.connections where business_id = ${who.businessId}`;
    expect(saved).toHaveLength(0);
  });

  it("Given a finished, or a 10 minutes old, sign in, when it is finished again, then 409 `connect_expired`", async () => {
    const [app, who] = [makeApp(), await owner()];
    const used = await startState(who, app);
    expect((await finish(who, app, used)).status).toBe(201);
    expect(await codeOf(await finish(who, app, used))).toBe("connect_expired");
    const old = await startState(who, app);
    await db.admin`update connections.sign_ins set created_at = now() - interval '10 minutes'
      where business_id = ${who.businessId}`;
    expect(await codeOf(await finish(who, app, old))).toBe("connect_expired");
  });

  it("Given a person whose right was taken away after `start`, when they finish, then 404", async () => {
    const [app, boss] = [makeApp(), await owner()];
    const who = await tech(boss);
    const state = await startState(who, app);
    await db.admin`update identity.memberships set active = false
      where business_id = ${boss.businessId} and user_id = ${who.userId}`;
    expect((await finish(who, app, state)).status).toBe(404);
  });

  it("Given a key the vendor refuses, then 422 `connect_refused`; given no answer, then 503; and nothing is saved", async () => {
    const [app, who] = [makeApp(), await owner()];
    vendor.refuse = true;
    const refused = await connectKey(who, app);
    expect([refused.status, await codeOf(refused)]).toEqual([422, "connect_refused"]);
    vendor.refuse = false;
    vendor.down = true;
    const down = await connectKey(who, app);
    expect([down.status, await codeOf(down)]).toEqual([503, "app_unavailable"]);
    const saved =
      await db.admin`select 1 from connections.connections where business_id = ${who.businessId}`;
    expect(saved).toHaveLength(0);
  });

  it("Given a user and an app password, when they are right, then it is connected; without a user it is refused", async () => {
    const [app, who] = [makeApp(), await owner()];
    const path = "/integrations/made_up_password/connect";
    expect((await who.call(app, "POST", path, { key: "pw" })).status).toBe(422);
    expect((await who.call(app, "POST", path, { key: "pw", user: "dana" })).status).toBe(201);
  });

  it("a sign in app can't be connected with a key, nor a key app with a sign in", async () => {
    const [app, who] = [makeApp(), await owner()];
    expect((await connectKey(who, app, "made_up_calendar")).status).toBe(404);
    expect((await who.call(app, "POST", "/integrations/made_up_phone/start")).status).toBe(404);
  });

  it("Given a business with one account of an app, when it connects a second account, then both are active. Given the same account again, then 409 `already_connected`", async () => {
    const [app, who] = [makeApp(), await owner()];
    await idOf(await connectKey(who, app, "made_up_password").then(() => connectKey(who, app)));
    const same = await connectKey(who, app);
    expect([same.status, await codeOf(same)]).toEqual([409, "already_connected"]);
    vendor.account = `acct-${randomUUID()}`;
    await idOf(await connectKey(who, app));
  });

  it("Given an account live in one business at an app with one shared webhook address, when another business connects it, then 409 `already_connected`, until the first disconnects", async () => {
    const [app, who, other] = [makeApp(), await owner(), await owner()];
    const id = await idOf(await connectKey(who, app));
    expect(await codeOf(await connectKey(other, app))).toBe("already_connected");
    expect((await who.call(app, "DELETE", `/connections/${id}`)).status).toBe(204);
    await idOf(await connectKey(other, app));
  });

  it("Given a shared account that broke in one business, when another connects it, then it is theirs and the first can't repair it", async () => {
    const [app, who, other] = [makeApp(), await owner(), await owner()];
    const id = await idOf(await connectKey(who, app));
    await app.connections.use(id, async () => {
      throw new AccessGone();
    });
    await idOf(await connectKey(other, app));
    expect(await codeOf(await connectKey(who, app))).toBe("already_connected");
  });

  it("a label longer than we keep is cut", async () => {
    const [app, who] = [makeApp(), await owner()];
    vendor.label = "x".repeat(300);
    const id = await idOf(await connectKey(who, app));
    expect((await row(id)).account_label).toBe("x".repeat(200));
  });

  it("too many tries in an hour answer 429", async () => {
    const [app, who] = [makeApp(), await owner()];
    vendor.refuse = true;
    const statuses: number[] = [];
    for (let n = 0; n < 21; n++) statuses.push((await connectKey(who, app)).status);
    expect(statuses.slice(0, 20).every((status) => status === 422)).toBe(true);
    expect(statuses[20]).toBe(429);
  });
});

describe("settings and disconnecting", () => {
  it("Given settings that don't match the app's schema, when they are saved, then 422; the right ones are saved", async () => {
    const [app, who] = [makeApp(), await owner()];
    const id = await signIn(who, app);
    const bad = await who.call(app, "PATCH", `/connections/${id}`, { settings: { other: "x" } });
    expect([bad.status, await codeOf(bad)]).toEqual([422, "bad_settings"]);
    const good = await who.call(app, "PATCH", `/connections/${id}`, {
      settings: { calendar: "work" },
    });
    expect(await json(good)).toMatchObject({ connection: { settings: { calendar: "work" } } });
  });

  it("a person's own connection can't be seen or changed by the owner", async () => {
    const [app, boss] = [makeApp(), await owner()];
    const id = await signIn(await tech(boss), app);
    expect(JSON.stringify(await json(await boss.call(app, "GET", "/integrations")))).not.toContain(
      id,
    );
    expect((await boss.call(app, "DELETE", `/connections/${id}`)).status).toBe(404);
  });

  it("Given a connection, when it is disconnected, then its secret, name and account id are gone even when the vendor does not answer", async () => {
    const [app, who] = [makeApp(), await owner()];
    const id = await signIn(who, app);
    vendor.down = true;
    expect((await who.call(app, "DELETE", `/connections/${id}`)).status).toBe(204);
    expect(await row(id)).toMatchObject({
      status: "disconnected",
      sealed_secret: null,
      account_label: null,
      vendor_account_id: `ended:${id}`,
    });
    vendor.down = false;
    const again = await signIn(who, app);
    await who.call(app, "DELETE", `/connections/${again}`);
    expect(vendor.revoked).toEqual(["access-c1"]);
  });
});

describe("using a connection", () => {
  const use = async (app: App, id: string) => {
    const seen: string[] = [];
    const result = await app.connections.use(id, async (account) => {
      seen.push(account.secret.access);
      return "done";
    });
    return { result, seen };
  };

  it("Given a saved connection, when the row is read in the database, then the secret is not readable, and it does not open in another row", async () => {
    const [app, who, other] = [makeApp(), await owner(), await owner()];
    const id = await signIn(who, app);
    const { sealed_secret } = await row(id);
    expect(JSON.stringify(await row(id))).not.toMatch(/access-c1|renewal-0/);
    vendor.account = `acct-${randomUUID()}`;
    const copy = await signIn(other, app);
    await db.admin`update connections.connections set sealed_secret = ${sealed_secret as string}
      where id = ${copy}`;
    await expect(use(app, copy)).rejects.toThrow("does not open");
    expect((await row(copy)).status).toBe("active");
  });

  it("no secret, label or account id is in the audit log", async () => {
    const [app, who] = [makeApp(), await owner()];
    await signIn(who, app);
    const log = await db.admin`select * from audit.log where business_id = ${who.businessId}
      and table_name like 'connections.%'`;
    expect(log.length).toBeGreaterThan(0);
    expect(JSON.stringify(log)).not.toMatch(/v1\.k1|dana@example|acct-/);
  });

  it("Given a new sealing key, when an old connection is used, then it still works and is sealed with the new key", async () => {
    const [app, who] = [makeApp(), await owner()];
    const id = await signIn(who, app);
    const next = makeApp({ key: `${NEW_KEY},${KEY}` });
    expect((await use(next, id)).result).toEqual({ ok: true, value: "done" });
    expect((await row(id)).sealed_secret).toMatch(/^v1\.k2\./);
    expect((await use(makeApp({ key: NEW_KEY }), id)).seen).toEqual(["access-c1"]);
  });

  it("Given a new sealing key, when it is used while another renews it, then the renewed secret is kept", async () => {
    const [app, who] = [makeApp(), await owner()];
    const id = await signIn(who, app);
    vendor.renewDelayMs = 400;
    const ended = app.connections.use(id, async ({ secret }) => {
      if (secret.access === "access-c1") throw new AccessGone();
      return secret.access;
    });
    await vi.waitFor(async () => expect((await row(id)).renewing_until).not.toBeNull());
    const next = makeApp({ key: `${NEW_KEY},${KEY}` });
    expect((await use(next, id)).seen).toEqual(["access-c1"]);
    expect(await ended).toEqual({ ok: true, value: "renewed-1" });
    expect(await row(id)).toMatchObject({ status: "active", secret_version: 2 });
    expect((await use(next, id)).seen).toEqual(["renewed-1"]);
    expect((await row(id)).sealed_secret).toMatch(/^v1\.k2\./);
  });

  it("Given a token that ends in under 5 minutes, when two calls use it at once, then it is renewed once and both work", async () => {
    vendor.expiresAt = soon(4 * 60_000);
    vendor.renewDelayMs = 300;
    const [app, who] = [makeApp(), await owner()];
    const id = await signIn(who, app);
    const both = await Promise.all([use(app, id), use(makeApp(), id)]);
    expect(both.map(({ seen }) => seen)).toEqual([["renewed-1"], ["renewed-1"]]);
    expect(vendor.renewals).toBe(1);
  });

  it("Given a vendor that gives a new renewal key each time, when a token is renewed, then the new key is saved before the token is used", async () => {
    vendor.expiresAt = soon(60_000);
    const [app, who] = [makeApp(), await owner()];
    const id = await signIn(who, app);
    const before = await row(id);
    await app.connections.use(id, async () => {
      const now = await row(id);
      expect(now.sealed_secret).not.toBe(before.sealed_secret);
      expect(now.secret_version).toBe(2);
    });
    await db.admin`update connections.connections set expires_at = now() where id = ${id}`;
    expect((await use(app, id)).seen).toEqual(["renewed-2"]);
  });

  it("Given the vendor says the access is gone, when it is used, then the status is `broken`, the secret is gone and one `ConnectionBroken` is written", async () => {
    const [app, who] = [makeApp(), await owner()];
    const id = await signIn(who, app);
    vendor.gone = true;
    const gone = () =>
      app.connections.use(id, async () => {
        throw new AccessGone();
      });
    expect(await gone()).toEqual({ ok: false, reason: "not_connected" });
    expect(await gone()).toEqual({ ok: false, reason: "not_connected" });
    expect(await row(id)).toMatchObject({ status: "broken", sealed_secret: null });
    expect(await events(who.businessId)).toEqual(["ConnectionReady", "ConnectionBroken"]);
  });

  it("Given a token the vendor ended early, when it can be renewed, then it is renewed and the call runs again", async () => {
    const [app, who] = [makeApp(), await owner()];
    const id = await signIn(who, app);
    const result = await app.connections.use(id, async ({ secret }) => {
      if (secret.access === "access-c1") throw new AccessGone();
      return secret.access;
    });
    expect(result).toEqual({ ok: true, value: "renewed-1" });
    expect((await row(id)).status).toBe("active");
  });

  it("Given a vendor time-out, when it is used or renewed, then the error goes on and the status stays `active`", async () => {
    const [app, who] = [makeApp(), await owner()];
    const id = await signIn(who, app);
    await expect(
      app.connections.use(id, async () => {
        throw new Error("timeout");
      }),
    ).rejects.toThrow("timeout");
    await db.admin`update connections.connections set expires_at = now() where id = ${id}`;
    vendor.down = true;
    await expect(use(app, id)).rejects.toThrow("timeout");
    vendor.down = false;
    expect((await use(app, id)).seen).toEqual(["renewed-1"]);
  });

  it("Given a broken connection, when the owner connects again, then the same connection is active and ready is told again", async () => {
    const [app, who] = [makeApp(), await owner()];
    const id = await idOf(await connectKey(who, app));
    await app.connections.use(id, async () => {
      throw new AccessGone();
    });
    expect(await idOf(await connectKey(who, app))).toBe(id);
    expect(await events(who.businessId)).toEqual([
      "ConnectionReady",
      "ConnectionBroken",
      "ConnectionReady",
    ]);
  });

  it("Given an app switched off here, when a connection is used, then the vendor is not called and it says so", async () => {
    const who = await owner();
    const id = await signIn(who, makeApp());
    const { result, seen } = await use(makeApp({ off: ["made_up_calendar"] }), id);
    expect(result).toEqual({ ok: false, reason: "app_off" });
    expect(seen).toEqual([]);
  });

  it("a renewal inside a database transaction is refused", async () => {
    vendor.expiresAt = soon(60_000);
    const [app, who] = [makeApp(), await owner()];
    const id = await signIn(who, app);
    await expect(db.openDb(1).asSystem(() => use(app, id))).rejects.toThrow("transaction");
  });
});

describe("people and businesses that go", () => {
  it.each([
    ["is turned off", { active: false }],
    ["leaves", { active: false, deleted_at: new Date() }],
  ])(
    "Given a person who %s, when it is saved, then their own secrets are gone and the business's stay",
    async (_, change) => {
      const [app, boss] = [makeApp(), await owner()];
      const who = await tech(boss);
      const own = await signIn(who, app);
      vendor.account = `acct-${randomUUID()}`;
      const shared = await idOf(await connectKey(boss, app));
      await startState(who, app);
      await db.admin`update identity.memberships set ${db.admin(change)}
      where business_id = ${boss.businessId} and user_id = ${who.userId}`;
      expect(await row(own)).toMatchObject({ status: "disconnected", sealed_secret: null });
      expect((await row(shared)).status).toBe("active");
      const waiting =
        await db.admin`select 1 from connections.sign_ins where user_id = ${who.userId}`;
      expect(waiting).toHaveLength(0);
    },
  );

  it.each([
    [
      "a person who is leaving",
      (businessId: string, userId: string, tx: postgres.TransactionSql) =>
        tx`update identity.memberships set active = false
            where business_id = ${businessId} and user_id = ${userId}`,
    ],
    [
      "a business that is closing",
      (businessId: string, _: string, tx: postgres.TransactionSql) =>
        tx`update identity.businesses set deleted_at = now() where id = ${businessId}`,
    ],
  ])(
    "Given %s, when a sign in is saved at the same moment, then no secret stays",
    async (_, end) => {
      const [app, boss] = [makeApp(), await owner()];
      const who = await tech(boss);
      const state = await startState(who, app);
      vendor.exchangeDelayMs = 400;
      const finished = finish(who, app, state);
      // The sign in is taken, and the app is being asked.
      await vi.waitFor(async () => {
        const waiting =
          await db.admin`select 1 from connections.sign_ins where user_id = ${who.userId}`;
        expect(waiting).toHaveLength(0);
      });
      await db.admin.begin(async (tx) => {
        await end(boss.businessId, who.userId, tx);
        // Long enough for the save to start: it waits for this transaction.
        await new Promise((done) => setTimeout(done, 1_000));
      });
      expect((await finished).status).toBe(404);
      const kept = await db.admin`select 1 from connections.connections
      where business_id = ${boss.businessId} and sealed_secret is not null`;
      expect(kept).toHaveLength(0);
    },
  );

  it("Given a business that closes, when it is saved, then all its secrets are gone", async () => {
    const [app, boss] = [makeApp(), await owner()];
    const [own, shared] = [await signIn(boss, app), await idOf(await connectKey(boss, app))];
    await db.admin`update identity.businesses set deleted_at = now() where id = ${boss.businessId}`;
    for (const id of [own, shared]) {
      expect(await row(id)).toMatchObject({ status: "disconnected", sealed_secret: null });
    }
  });
});

describe("the functions for background work", () => {
  it("refuse a signed-in caller", async () => {
    const [app, who] = [makeApp(), await owner()];
    const id = await signIn(who, app);
    const pool = db.openDb(1);
    for (const sql of [
      "select connections.open($1)",
      "select connections.claim_renewal($1, 1)",
      "select connections.mark_broken($1, 1, 'x')",
    ]) {
      await expect(pool.asCaller(who.userId, (query) => query(sql, [id]))).rejects.toThrow();
    }
    expect((await row(id)).status).toBe("active");
  });
});
