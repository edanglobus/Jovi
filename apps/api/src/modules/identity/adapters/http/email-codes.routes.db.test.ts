// B132 acceptance: sign up and forgot password on the real database (Postgres code and login
// stores, the new migrations), as a login copy of jovi_api. Vendors stay fakes.
// Spec: agent-os/specs/2026-12-15-0510-login-without-sms (acceptance.md, shape.md "B132 build")
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createFakeSessionMinter, type SessionMinter } from "../../../../integrations/auth-session";
import { createFakeEmailSender } from "../../../../integrations/email";
import { startTestDb, type TestDb } from "../../../../platform/testing";
import { createPasswordHasher } from "../../index";

const PASSWORD = "blue-van-keys-42";
const NEW_PASSWORD = "red-truck-locks-77";

let db: TestDb;
let ipNo = 0;

beforeAll(async () => {
  db = await startTestDb();
}, 60_000);

afterEach(() => {
  vi.useRealTimers();
});

afterAll(async () => {
  await db?.stop();
});

/** The fake minter, with a Supabase user row (placeholder email only) like the real adapter. */
function minterOnDb() {
  const fake = createFakeSessionMinter({ users: [] });
  const minter: SessionMinter = {
    ...fake,
    ensureEmailUser: async () => {
      const id = randomUUID();
      await db.admin`insert into auth.users (id) values (${id})`;
      fake.users.push({ id, phone: "", email: `${randomUUID()}@login.invalid` });
      return id;
    },
    removeUser: async (id) => {
      await db.admin`delete from auth.users where id = ${id}`;
      await fake.removeUser(id);
    },
  };
  return { fake, minter };
}

function setup() {
  const email = createFakeEmailSender();
  const { fake, minter } = minterOnDb();
  const app = db.app({
    email,
    sessionMinter: minter,
    leakedPasswords: { isLeaked: async () => false },
    trustedProxyCount: 1,
  });
  // Each test its own address, so the per-IP limits of one test never touch another.
  ipNo += 1;
  const ip = `10.0.${ipNo}.1`;
  const post = (path: string, body: unknown) =>
    app.request(path, {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": ip },
      body: JSON.stringify(body),
    });
  const lastCode = (to: string) =>
    email.sent
      .filter((m) => m.to === to)
      .at(-1)
      ?.text.match(/\b(\d{6})\b/)?.[1] ?? "no code";
  const signUp = async (to: string, more: { phone?: string; name?: string } = {}) => {
    await post("/auth/sign-up/codes", { email: to });
    return post("/auth/sign-up", {
      email: to,
      code: lastCode(to),
      password: PASSWORD,
      name: "Sam",
      ...more,
    });
  };
  return { post, signUp, lastCode, email, minter: fake };
}

/**
 * B281: a signed-up person (no device yet) in their own business, so a new device notice has a
 * business to go to (messaging.notify_new_device_login).
 */
async function resetSetup(to: string) {
  const s = setup();
  await s.signUp(to);
  const userId = s.minter.minted.at(-1) ?? "";
  const token = await db.tokenFor(userId);
  const made = await db.app().request("/v1/businesses", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${token.bearer}` },
    body: JSON.stringify({
      id: randomUUID(),
      name: "Key Pro",
      timeZone: "America/New_York",
      tradePack: "locksmith",
    }),
  });
  if (made.status !== 201) throw new Error(`create business answered ${made.status}`);
  let resets = 0;
  const logIn = (deviceId?: string) =>
    s.post("/auth/password-logins", {
      name: to,
      password: PASSWORD,
      ...(deviceId ? { deviceId } : {}),
    });
  /** Forgot password end to end; each reset past the 30 s resend wait of the one before. */
  const reset = async (deviceId?: string) => {
    resets += 1;
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() + resets * 31_000);
    await s.post("/auth/password-resets", { name: to });
    return s.post("/auth/password-resets/confirm", {
      name: to,
      code: s.lastCode(to),
      password: NEW_PASSWORD,
      ...(deviceId ? { deviceId } : {}),
    });
  };
  const notices = async () => {
    const [row] = await db.admin`
      select count(*)::int as n from messaging.notifications
       where user_id = ${userId} and category = 'new_device_login'`;
    return row?.n;
  };
  const rows = () => db.admin`
    select method, device_hmac from audit.login_events
     where user_id = ${userId} order by occurred_at`;
  return { userId, logIn, reset, notices, rows };
}

describe("Sign up on the real database (B132)", () => {
  it("Given two sign ups for one email at once with the right code, when both finish, then one user exists", async () => {
    const { post, lastCode } = setup();
    const to = "twice@example.com";
    await post("/auth/sign-up/codes", { email: to });
    const body = { email: to, code: lastCode(to), password: PASSWORD, name: "Sam" };

    const answers = await Promise.all([post("/auth/sign-up", body), post("/auth/sign-up", body)]);

    const rows = await db.admin`
      select count(*)::int as n from identity.user_logins where email = ${to}`;
    expect(answers.map((r) => r.status).sort()).toEqual([201, 422]);
    expect(rows[0]?.n).toBe(1);
  });

  it("Given a phone typed any way, when sign up saves it, then it is stored as E.164 contact phone; no phone is fine too", async () => {
    const { signUp, minter } = setup();

    const typed = await signUp("typed@example.com", { phone: "(512) 555-0212" });
    const typedId = minter.minted.at(-1) ?? "";
    const none = await signUp("nophone@example.com");
    const noneId = minter.minted.at(-1) ?? "";

    expect(typed.status).toBe(201);
    expect(none.status).toBe(201);
    const rows = await db.admin`
      select id, phone, name from identity.users where id in (${typedId}, ${noneId}) order by phone`;
    expect(rows).toEqual([
      { id: typedId, phone: "+15125550212", name: "Sam" },
      { id: noneId, phone: null, name: "Sam" },
    ]);
  });

  it("Given a new sign up, when the audit log is read, then it has a sign up row with no email, phone, code or password", async () => {
    const { signUp, lastCode, minter } = setup();
    const to = "audited@example.com";

    const response = await signUp(to, { phone: "+15125550213" });

    expect(response.status).toBe(201);
    const userId = minter.minted.at(-1) ?? "";
    const code = lastCode(to);
    const events = await db.admin`
      select * from audit.login_events where user_id = ${userId}`;
    const log = await db.admin`
      select * from audit.log where actor_user_id = ${userId} or row_id = ${userId}`;
    const written = JSON.stringify([events, log]);
    expect(events.map((row) => row.method)).toEqual(["sign_up"]);
    for (const raw of [to, "audited", "+15125550213", "5125550213", code, PASSWORD]) {
      expect(written).not.toContain(raw);
    }
  });
});

describe("Removed people on the real database (B132 review)", () => {
  it('Given a removed person\'s email, when a sign up code is asked for, then no code is sent and the "you already have an account" email goes to it (choice 3)', async () => {
    const { signUp, post, email, minter } = setup();
    const to = "removed@example.com";
    await signUp(to);
    const userId = minter.minted.at(-1) ?? "";
    await db.admin`update identity.users set deleted_at = now() where id = ${userId}`;
    // Past the 30 s resend wait, which counts every code to this address.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() + 31_000);

    const response = await post("/auth/sign-up/codes", { email: to });

    const last = email.sent.filter((m) => m.to === to).at(-1);
    expect(response.status).toBe(202);
    expect(last?.text).not.toMatch(/\b\d{6}\b/);
    expect(`${last?.subject} ${last?.text}`).toMatch(/already have an account/i);
  });
});

describe("Phone rules on the real database (B132)", () => {
  it("Given a contact phone, when log in, forgot password or join is tried with it, then it is not accepted as a name or proof (choice 6)", async () => {
    // B132 builds forgot password; log in (B37) and join (B38) add their own checks.
    const { signUp, post, email } = setup();
    const signedUp = await signUp("contact@example.com", { phone: "+15125550214" });
    const sentBefore = email.sent.length;

    const byPhone = await post("/auth/password-resets", { name: "+15125550214" });
    const byTypedPhone = await post("/auth/password-resets", { name: "(512) 555-0214" });
    const unknown = await post("/auth/password-resets", { name: "nobody@example.com" });

    expect(signedUp.status).toBe(201);
    expect(byPhone.status).toBe(202);
    expect(await byPhone.json()).toEqual(await unknown.json());
    expect(byTypedPhone.status).toBe(202);
    expect(email.sent).toHaveLength(sentBefore);
  });
});

describe("Forgot password on the real database (B132 review)", () => {
  it("Given the right reset code, when the reset is confirmed, then identity.password_reset_save stores the new hash and writes one password_reset login row", async () => {
    const { signUp, post, lastCode, minter } = setup();
    const to = "reset@example.com";
    await signUp(to);
    const userId = minter.minted.at(-1) ?? "";
    // Past the 30 s resend wait, which counts every code to this address.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() + 31_000);

    const asked = await post("/auth/password-resets", { name: to });
    const response = await post("/auth/password-resets/confirm", {
      name: to,
      code: lastCode(to),
      password: NEW_PASSWORD,
    });

    const [login] = await db.admin`
      select password_hash from identity.user_logins where user_id = ${userId}`;
    const events = await db.admin`
      select method from audit.login_events where user_id = ${userId} order by occurred_at`;
    const hasher = createPasswordHasher();
    expect(asked.status).toBe(202);
    expect(response.status).toBe(200);
    expect(await hasher.verify(String(login?.password_hash), NEW_PASSWORD)).toBe(true);
    expect(await hasher.verify(String(login?.password_hash), PASSWORD)).toBe(false);
    expect(events.map((row) => row.method)).toEqual(["sign_up", "password_reset"]);
  });
});

// B281: the reset log in sends the device id. Spec: agent-os/specs/2026-12-19-1145-reset-device-id
describe("Reset log in with a device id on the real database (B281)", () => {
  it("Given the real database, when a right reset with a deviceId is posted, then audit.login_events keeps a 64 hex hmac of it with method password_reset", async () => {
    const { reset, rows } = await resetSetup("reset-device@example.com");
    const device = randomUUID();

    const response = await reset(device);

    const written = await rows();
    const resetRow = written.find((row) => row.method === "password_reset");
    expect(response.status).toBe(200);
    expect(String(resetRow?.device_hmac)).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(written)).not.toContain(device);
  });

  it("Given a person who logged in from device A, when they reset from device A, then no notice is made", async () => {
    const { logIn, reset, notices } = await resetSetup("reset-same-device@example.com");
    const deviceA = randomUUID();
    const loggedIn = await logIn(deviceA);

    const response = await reset(deviceA);

    expect(loggedIn.status).toBe(200);
    expect(response.status).toBe(200);
    expect(await notices()).toBe(0);
  });

  it("Given a person who logged in from device A, when they reset from device B, then one new_device_login notice is made for that person", async () => {
    const { logIn, reset, notices } = await resetSetup("reset-new-device@example.com");
    const loggedIn = await logIn(randomUUID());

    const response = await reset(randomUUID());

    expect(loggedIn.status).toBe(200);
    expect(response.status).toBe(200);
    expect(await notices()).toBe(1);
  });

  it("Given a person whose earlier logins had no device, when they reset with a device, then no notice is made", async () => {
    const { logIn, reset, notices, rows } = await resetSetup("reset-first-device@example.com");
    const loggedIn = await logIn();

    const response = await reset(randomUUID());

    const written = await rows();
    expect(loggedIn.status).toBe(200);
    expect(response.status).toBe(200);
    expect(String(written.find((row) => row.method === "password_reset")?.device_hmac)).toMatch(
      /^[0-9a-f]{64}$/,
    );
    expect(await notices()).toBe(0);
  });

  it("Given the same deviceId, when it is posted to logInWithPassword and to confirmPasswordReset, then both login rows keep the same hmac", async () => {
    const { logIn, reset, rows } = await resetSetup("reset-one-hmac@example.com");
    const device = randomUUID();
    await logIn(device);

    const response = await reset(device);

    const written = await rows();
    const password = written.find((row) => row.method === "password")?.device_hmac;
    const passwordReset = written.find((row) => row.method === "password_reset")?.device_hmac;
    expect(response.status).toBe(200);
    expect(password).toMatch(/^[0-9a-f]{64}$/);
    expect(passwordReset).toBe(password);
  });
});

describe("Reset log in with a device id: permissions (B281)", () => {
  it("Public pre-login route, no caller: no change. Given two people who logged in from a device, when one resets from a new device, then the notice goes only to the person whose password was reset", async () => {
    const reset = await resetSetup("reset-notice-owner@example.com");
    const other = await resetSetup("reset-notice-other@example.com");
    await reset.logIn(randomUUID());
    await other.logIn(randomUUID());

    const response = await reset.reset(randomUUID());

    expect(response.status).toBe(200);
    expect(await reset.notices()).toBe(1);
    expect(await other.notices()).toBe(0);
  });
});

describe("Code sends on the real database (B132 review)", () => {
  it("Given two code requests for one address at once, when both finish, then the advisory lock lets only one pass: one code row, one email, one resend_too_soon", async () => {
    const { post, email } = setup();
    const to = "racing@example.com";

    const answers = await Promise.all([
      post("/auth/sign-up/codes", { email: to }),
      post("/auth/sign-up/codes", { email: to }),
    ]);

    const statuses = answers.map((r) => r.status).sort();
    const codes = [];
    for (const answer of answers) {
      if (answer.status === 429)
        codes.push(((await answer.json()) as { error: { code: string } }).error.code);
    }
    expect(statuses).toEqual([202, 429]);
    expect(codes).toEqual(["resend_too_soon"]);
    expect(email.sent.filter((m) => m.to === to)).toHaveLength(1);
  });
});
