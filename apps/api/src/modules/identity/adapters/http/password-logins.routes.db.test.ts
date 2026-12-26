// B37 acceptance on the real database: password login, lockout rows, reserved usernames and
// ending sessions (Postgres stores, the B37 migrations), as a login copy of jovi_api. Vendors stay
// fakes; the session minter writes auth.sessions and auth.refresh_tokens rows like GoTrue.
// Specs: agent-os/specs/2026-12-13-0840-login (acceptance.md, "Email or username and password
// API") and agent-os/specs/2026-12-15-0510-login-without-sms (shape.md "B37 build").
import { createHmac, randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createFakeSessionMinter, type SessionMinter } from "../../../../integrations/auth-session";
import { createFakeEmailSender } from "../../../../integrations/email";
import type { Caller } from "../../../../platform/http";
import type { LogFields, Logger } from "../../../../platform/logger";
import { startTestDb, type TestDb } from "../../../../platform/testing";

const PASSWORD = "blue-van-keys-42";
const NEW_PASSWORD = "red-truck-locks-77";
const WRONG = "not-the-password-0";
const LIMITS_SECRET = "db-test-limits-hmac-secret-0123456789abcdef";
const ROTATED_LIMITS_SECRET = "db-test-rotated-limits-secret-0123456789ab";
const RESERVED_SECRET = "db-test-reserved-names-secret-0123456789ab";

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

function captureLogger() {
  const lines: { message: string; fields: LogFields | undefined }[] = [];
  const make = (bound: LogFields): Logger => {
    const at = (message: string, fields?: LogFields): void => {
      lines.push({ message, fields: { ...bound, ...fields } });
    };
    return {
      debug: at,
      info: at,
      warn: at,
      error: at,
      fatal: at,
      child: (fields) => make({ ...bound, ...fields }),
    };
  };
  return { logger: make({}), lines };
}

/**
 * The fake minter on the database: a Supabase user row (placeholder email only), and each minted
 * session as an auth.sessions row with one refresh token, like GoTrue. Bearers map to the caller
 * with the session id (the JWT `session_id` claim).
 */
function minterOnDb(tokens: Map<string, Caller>) {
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
    mint: async (userId) => {
      const pair = await fake.mint(userId);
      const sessionId = randomUUID();
      await db.admin`insert into auth.sessions (id, user_id) values (${sessionId}, ${userId})`;
      await db.admin`
        insert into auth.refresh_tokens (token, user_id, session_id)
        values (${pair.refreshToken}, ${userId}, ${sessionId})`;
      tokens.set(pair.accessToken, { userId, businesses: {}, sessionId });
      return pair;
    },
  };
  return { fake, minter };
}

interface Person {
  userId: string;
  email: string;
  token: string;
  sessionId: string;
}

function setup(secrets: { limitsHmacSecret?: string; reservedNamesHmacSecret?: string } = {}) {
  const email = createFakeEmailSender();
  const tokens = new Map<string, Caller>();
  const { fake, minter } = minterOnDb(tokens);
  const { logger, lines } = captureLogger();
  const app = db.app({
    logger,
    email,
    sessionMinter: minter,
    leakedPasswords: { isLeaked: async () => false },
    trustedProxyCount: 1,
    limitsHmacSecret: secrets.limitsHmacSecret ?? LIMITS_SECRET,
    reservedNamesHmacSecret: secrets.reservedNamesHmacSecret ?? RESERVED_SECRET,
    verifyToken: async (token) => {
      const caller = tokens.get(token);
      if (!caller) throw new Error("unknown test bearer");
      return caller;
    },
  });
  // Each setup its own address, so the per-IP limits of one test never touch another.
  ipNo += 1;
  const ip = `10.37.${ipNo}.1`;
  const send = (method: string, path: string, body: unknown, token?: string) =>
    app.request(path, {
      method,
      headers: {
        "content-type": "application/json",
        "x-forwarded-for": ip,
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  const lastCode = (to: string) =>
    email.sent
      .filter((m) => m.to === to)
      .at(-1)
      ?.text.match(/\b(\d{6})\b/)?.[1] ?? "no code";
  /** A person made through sign up (B132) with PASSWORD and one session. */
  const person = async (
    address: string,
    more: { phone?: string; name?: string } = {},
  ): Promise<Person> => {
    await send("POST", "/auth/sign-up/codes", { email: address });
    const answer = await send("POST", "/auth/sign-up", {
      email: address,
      code: lastCode(address),
      password: PASSWORD,
      name: "Sam",
      ...more,
    });
    if (answer.status !== 201) throw new Error(`sign up answered ${answer.status}`);
    const { session } = (await answer.json()) as { session: { accessToken: string } };
    const caller = tokens.get(session.accessToken);
    return {
      userId: caller?.userId ?? "",
      email: address,
      token: session.accessToken,
      sessionId: caller?.sessionId ?? "",
    };
  };
  /** Another session of the person, as if logged in on another phone. */
  const otherSession = async (who: Person) => {
    const pair = await minter.mint(who.userId);
    return tokens.get(pair.accessToken)?.sessionId ?? "";
  };
  const logIn = (name: string, password: string, deviceId?: string) =>
    send("POST", "/auth/password-logins", { name, password, ...(deviceId ? { deviceId } : {}) });
  const setUsername = (who: Person, username: string) =>
    send("PUT", "/v1/me/username", { username, currentPassword: PASSWORD }, who.token);
  const lock = async (name: string) => {
    for (let i = 0; i < 5; i++) await logIn(name, WRONG);
  };
  /** Past the 30 s resend wait, which counts every code to an address. */
  const later = (seconds: number) => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() + seconds * 1000);
  };
  return {
    send,
    lastCode,
    person,
    otherSession,
    logIn,
    setUsername,
    lock,
    later,
    email,
    lines,
    minter: fake,
  };
}

/** The person's sessions still in auth.sessions, and their refresh tokens still usable. */
async function liveSessions(userId: string) {
  const sessions = await db.admin`
    select id from auth.sessions where user_id = ${userId} order by id`;
  const tokens = await db.admin`
    select session_id from auth.refresh_tokens
     where user_id = ${userId} and not coalesce(revoked, false) order by session_id`;
  return {
    sessions: sessions.map((row) => String(row.id)),
    refreshTokens: [...new Set(tokens.map((row) => String(row.session_id)))],
  };
}

/** audit.log rows about the person written since `since`. */
async function auditRows(userId: string, since: Date) {
  return db.admin`
    select * from audit.log
     where (actor_user_id = ${userId} or row_id = ${userId}) and occurred_at >= ${since}`;
}

/** Every row of every identity and audit table, as text. */
async function everyStoredRow() {
  const tables = await db.admin`
    select table_schema, table_name from information_schema.tables
     where table_schema in ('identity', 'audit') and table_type = 'BASE TABLE'`;
  const parts: string[] = [];
  for (const { table_schema, table_name } of tables) {
    const rows = await db.admin.unsafe(
      `select coalesce(json_agg(t)::text, '') as dump from "${table_schema}"."${table_name}" t`,
    );
    parts.push(String(rows[0]?.dump ?? ""));
  }
  return parts.join("\n");
}

const loginAttemptCount = async () =>
  Number((await db.admin`select count(*)::int as n from identity.login_attempts`)[0]?.n);

describe("Usernames on the real database (B37)", () => {
  it("Given a username of a deleted user, when another person picks it, then it is refused", async () => {
    const { person, setUsername } = setup();
    const sam = await person("deleted-sam@example.com");
    const lee = await person("picker-lee@example.com");
    const saved = await setUsername(sam, "gone_sam");
    await db.admin`update identity.users set deleted_at = now() where id = ${sam.userId}`;

    const response = await setUsername(lee, "gone_sam");

    expect(saved.status).toBe(200);
    expect(response.status).toBe(409);
    expect(((await response.json()) as { error: { code: string } }).error.code).toBe(
      "username_taken",
    );
  });

  it("Given the lockout secret is rotated (the reserved-names secret never rotates), when an erased name is picked, then it is still refused", async () => {
    const before = setup({ limitsHmacSecret: LIMITS_SECRET });
    const sam = await before.person("erased-sam@example.com");
    const saved = await before.setUsername(sam, "erased_sam");
    // Erase (B232) clears the readable username; only its HMAC stays reserved.
    await db.admin`
      update identity.users set username = null, deleted_at = now() where id = ${sam.userId}`;
    const after = setup({ limitsHmacSecret: ROTATED_LIMITS_SECRET });
    const lee = await after.person("rotated-lee@example.com");

    const response = await after.setUsername(lee, "erased_sam");

    expect(saved.status).toBe(200);
    expect(response.status).toBe(409);
  });

  it("Given a person changed their username, when they pick their own old one again, then it is saved", async () => {
    const { person, setUsername } = setup();
    const sam = await person("own-name-sam@example.com");
    await setUsername(sam, "own_old");
    await setUsername(sam, "own_new");

    const response = await setUsername(sam, "own_old");

    expect(response.status).toBe(200);
    const [row] = await db.admin`select username from identity.users where id = ${sam.userId}`;
    expect(row?.username).toBe("own_old");
  });
});

describe("Lockout rows on the real database (B37)", () => {
  it("Given one wrong current password for a person with an email and a username, when the per-IP cap counts it, then it counts once", async () => {
    const { person, setUsername, send } = setup();
    const sam = await person("ip-once-sam@example.com");
    await setUsername(sam, "ip_once_sam");
    await db.admin`delete from identity.login_attempts`;

    const wrong = await send(
      "POST",
      "/v1/me/password",
      { currentPassword: WRONG, newPassword: "red-truck-locks-77" },
      sam.token,
    );

    const [row] = await db.admin`
      select count(*)::int as names, count(distinct try_id)::int as tries
        from identity.login_attempts`;
    expect(wrong.status).toBe(422);
    // B274: one account lock key per try, not one row per name.
    expect({ names: row?.names, tries: row?.tries }).toEqual({ names: 1, tries: 1 });
  });

  it("Given a lockout, when its stored row and the logs are read, then they hold an HMAC (server secret) of the typed name and IP, not the raw values", async () => {
    const one = setup({ limitsHmacSecret: LIMITS_SECRET });
    const other = setup({ limitsHmacSecret: ROTATED_LIMITS_SECRET });
    await db.admin`delete from identity.login_attempts`;

    const first = await one.logIn("Hmac.Typed_Name", WRONG);
    const second = await other.logIn("Hmac.Typed_Name", WRONG);

    const rows = await db.admin`select * from identity.login_attempts`;
    const written = JSON.stringify([rows, one.lines, other.lines]);
    expect(first.status).toBe(422);
    expect(second.status).toBe(422);
    expect(rows).toHaveLength(2);
    for (const row of rows) {
      expect(row.name_hmac).toMatch(/^[0-9a-f]{64}$/);
      expect(row.ip_hmac).toMatch(/^[0-9a-f]{64}$/);
    }
    // Keyed by the server secret: another secret gives another HMAC of the same name.
    expect(rows[0]?.name_hmac).not.toBe(rows[1]?.name_hmac);
    expect(written).not.toMatch(/hmac\.typed_name/i);
    expect(written).not.toMatch(/10\.37\.\d+\.1/);
  });

  it("Given one failed username login through the API, when `identity.login_attempts` is read, then it counts one failure, not two", async () => {
    const { person, setUsername, logIn } = setup();
    const sam = await person("one-failure@example.com");
    await setUsername(sam, "one_failure");
    const before = await loginAttemptCount();

    const response = await logIn("one_failure", WRONG);

    expect(response.status).toBe(422);
    expect((await loginAttemptCount()) - before).toBe(1);
  });
});

describe("Login rows and stored secrets on the real database (B37)", () => {
  it("Given a login from a device not seen before, when it succeeds, then the audit log gets a new device login row", async () => {
    const { person, logIn } = setup();
    const sam = await person("devices@example.com");

    const first = await logIn(sam.email, PASSWORD, randomUUID());
    const fromNew = await logIn(sam.email, PASSWORD, randomUUID());

    const rows = await db.admin`
      select method, device_hmac from audit.login_events
       where user_id = ${sam.userId} and method = 'password' order by occurred_at`;
    expect(first.status).toBe(200);
    expect(fromNew.status).toBe(200);
    expect(rows).toHaveLength(2);
    expect(rows[1]?.device_hmac).toMatch(/^[0-9a-f]{64}$/);
    expect(rows[1]?.device_hmac).not.toBe(rows[0]?.device_hmac);
  });

  it("Given a new device login row, when it is read, then it holds no phone, code or password", async () => {
    const { person, logIn, lastCode } = setup();
    const sam = await person("device-row@example.com", { phone: "+15125550237" });
    const deviceId = randomUUID();

    const response = await logIn(sam.email, PASSWORD, deviceId);

    const rows = await db.admin`
      select * from audit.login_events where user_id = ${sam.userId} and method = 'password'`;
    const written = JSON.stringify(rows);
    expect(response.status).toBe(200);
    expect(rows).toHaveLength(1);
    for (const raw of [
      "+15125550237",
      "5125550237",
      lastCode(sam.email),
      PASSWORD,
      sam.email,
      deviceId,
    ]) {
      expect(written).not.toContain(raw);
    }
  });

  it("Given a person with a password, when `auth.users` is read, then it holds no password hash and no email", async () => {
    const { person, send } = setup();
    const sam = await person("auth-users@example.com");

    const changed = await send(
      "POST",
      "/v1/me/password",
      { currentPassword: PASSWORD, newPassword: NEW_PASSWORD },
      sam.token,
    );

    const [row] = await db.admin`
      select email, encrypted_password from auth.users where id = ${sam.userId}`;
    expect(changed.status).toBe(204);
    expect(row?.encrypted_password ?? "").toBe("");
    expect(String(row?.email ?? "")).not.toContain("auth-users@example.com");
  });

  it("Given a password is saved, when `identity` and the logs are read, then only an Argon2 hash is stored and the raw password appears nowhere", async () => {
    const { person, send, lines } = setup();
    const sam = await person("raw-password@example.com");

    const changed = await send(
      "POST",
      "/v1/me/password",
      { currentPassword: PASSWORD, newPassword: NEW_PASSWORD },
      sam.token,
    );

    const [login] = await db.admin`
      select password_hash from identity.user_logins where user_id = ${sam.userId}`;
    const stored = await everyStoredRow();
    expect(changed.status).toBe(204);
    expect(String(login?.password_hash)).toMatch(/^\$argon2id\$/);
    expect(stored).not.toContain(NEW_PASSWORD);
    expect(JSON.stringify(lines)).not.toContain(NEW_PASSWORD);
  });
});

describe("Ending sessions on the real database (B37)", () => {
  it("Given a password reset, when it is done, then other sessions and refresh tokens of that user stop working and the lockout is cleared and an audit row is written", async () => {
    const { person, otherSession, lock, send, lastCode, later, logIn } = setup();
    const sam = await person("reset-sessions@example.com");
    const second = await otherSession(sam);
    await lock(sam.email);
    // Before the clock moves: audit rows take the database's clock.
    const since = new Date();
    later(31);

    await send("POST", "/auth/password-resets", { name: sam.email });
    const reset = await send("POST", "/auth/password-resets/confirm", {
      name: sam.email,
      code: lastCode(sam.email),
      password: NEW_PASSWORD,
    });

    const live = await liveSessions(sam.userId);
    expect(reset.status).toBe(200);
    expect(live.sessions).not.toContain(sam.sessionId);
    expect(live.sessions).not.toContain(second);
    expect(live.refreshTokens).not.toContain(sam.sessionId);
    expect(live.refreshTokens).not.toContain(second);
    expect((await logIn(sam.email, NEW_PASSWORD)).status).toBe(200);
    expect(await auditRows(sam.userId, since)).not.toHaveLength(0);
  });

  it("Given the reset audit row, when it is read, then it holds no phone, code or password", async () => {
    const { person, send, lastCode, later } = setup();
    const sam = await person("reset-audit@example.com", { phone: "+15125550238" });
    // Before the clock moves: audit rows take the database's clock.
    const since = new Date();
    later(31);

    await send("POST", "/auth/password-resets", { name: sam.email });
    const code = lastCode(sam.email);
    const reset = await send("POST", "/auth/password-resets/confirm", {
      name: sam.email,
      code,
      password: NEW_PASSWORD,
    });

    const rows = await auditRows(sam.userId, since);
    const written = JSON.stringify(rows);
    expect(reset.status).toBe(200);
    expect(rows).not.toHaveLength(0);
    for (const raw of ["+15125550238", "5125550238", code, PASSWORD, NEW_PASSWORD, "$argon2"]) {
      expect(written).not.toContain(raw);
    }
  });

  it("Given a reset, when it is done, then other sessions and refresh tokens of that user stop working, the lockout for the account's names is cleared and an audit row with no values is written (choice 4)", async () => {
    const { person, otherSession, setUsername, lock, send, lastCode, later, logIn } = setup();
    const sam = await person("reset-names@example.com");
    await setUsername(sam, "reset_names");
    const second = await otherSession(sam);
    await db.admin`delete from identity.login_attempts`;
    await lock(sam.email);
    await lock("reset_names");
    // Before the clock moves: audit rows take the database's clock.
    const since = new Date();
    later(31);

    await send("POST", "/auth/password-resets", { name: "reset_names" });
    const reset = await send("POST", "/auth/password-resets/confirm", {
      name: "reset_names",
      code: lastCode(sam.email),
      password: NEW_PASSWORD,
    });

    const live = await liveSessions(sam.userId);
    const rows = await auditRows(sam.userId, since);
    expect(reset.status).toBe(200);
    expect(live.sessions).not.toContain(sam.sessionId);
    expect(live.sessions).not.toContain(second);
    expect(live.refreshTokens).not.toContain(second);
    expect(await loginAttemptCount()).toBe(0);
    expect((await logIn("reset_names", NEW_PASSWORD)).status).toBe(200);
    expect(rows).not.toHaveLength(0);
    for (const row of rows) {
      expect(row.before).toBeNull();
      expect(row.after).toBeNull();
    }
  });

  it("Given a logged-in person changes their password, email or username, when it is saved, then other sessions and refresh tokens stop working and an audit row with no values is written", async () => {
    const { person, otherSession, send, lastCode } = setup();
    const sam = await person("changes@example.com");
    const since = new Date();

    const beforePassword = await otherSession(sam);
    const password = await send(
      "POST",
      "/v1/me/password",
      { currentPassword: PASSWORD, newPassword: NEW_PASSWORD },
      sam.token,
    );
    const afterPassword = await liveSessions(sam.userId);
    const beforeUsername = await otherSession(sam);
    const username = await send(
      "PUT",
      "/v1/me/username",
      { username: "changes_sam", currentPassword: NEW_PASSWORD },
      sam.token,
    );
    const afterUsername = await liveSessions(sam.userId);
    const beforeEmail = await otherSession(sam);
    await send(
      "POST",
      "/v1/me/email",
      { newEmail: "changes-new@example.com", currentPassword: NEW_PASSWORD },
      sam.token,
    );
    const email = await send(
      "POST",
      "/v1/me/email/confirm",
      { newEmail: "changes-new@example.com", code: lastCode("changes-new@example.com") },
      sam.token,
    );
    const afterEmail = await liveSessions(sam.userId);

    const rows = await auditRows(sam.userId, since);
    const written = JSON.stringify(rows);
    expect([password.status, username.status, email.status]).toEqual([204, 200, 200]);
    for (const [after, other] of [
      [afterPassword, beforePassword],
      [afterUsername, beforeUsername],
      [afterEmail, beforeEmail],
    ] as const) {
      expect(after.sessions).toContain(sam.sessionId);
      expect(after.refreshTokens).toContain(sam.sessionId);
      expect(after.sessions).not.toContain(other);
      expect(after.refreshTokens).not.toContain(other);
    }
    expect(rows.length).toBeGreaterThanOrEqual(3);
    for (const row of rows) {
      expect(row.before).toBeNull();
      expect(row.after).toBeNull();
    }
    for (const raw of [
      PASSWORD,
      NEW_PASSWORD,
      "changes_sam",
      "changes@example.com",
      "changes-new",
    ]) {
      expect(written).not.toContain(raw);
    }
  });

  it("Given a login email change, when it is done, then the old address gets a notice email and other sessions stop working (choice 5)", async () => {
    const { person, otherSession, send, lastCode, email } = setup();
    const sam = await person("old-address@example.com");
    const second = await otherSession(sam);
    const to = "new-address@example.com";

    await send("POST", "/v1/me/email", { newEmail: to, currentPassword: PASSWORD }, sam.token);
    const confirmed = await send(
      "POST",
      "/v1/me/email/confirm",
      { newEmail: to, code: lastCode(to) },
      sam.token,
    );

    const notice = email.sent.filter((m) => m.to === sam.email).at(-1);
    const live = await liveSessions(sam.userId);
    expect(confirmed.status).toBe(200);
    expect(`${notice?.subject} ${notice?.text}`).toMatch(
      /login email.*changed|changed.*login email/i,
    );
    expect(notice?.text).not.toMatch(/\b\d{6}\b/);
    expect(live.sessions).toEqual([sam.sessionId]);
    expect(live.sessions).not.toContain(second);
  });
});

// B274 acceptance on the real database: the account lock key in Postgres, the reset that clears
// it in its own transaction, and the hard per-IP cap under parallel tries (spec
// agent-os/specs/2026-12-19-0829-login-lockout-hardening, acceptance.md).
describe("Login lockout hardening on the real database (B274)", () => {
  /** The account's lock key, as the limits HMAC makes it (kind "account", LIMITS_HMAC_SECRET). */
  const accountKey = (userId: string) =>
    createHmac("sha256", LIMITS_SECRET).update(`account:${userId}`).digest("hex");
  const errorCode = async (response: Response) =>
    response.status === 200
      ? null
      : ((await response.json()) as { error: { code: string } }).error.code;

  it("Given a person with an email and a username, when 3 wrong passwords come by email and 2 by username within 15 minutes, then the 6th try by either name is refused with the neutral `login_failed`", async () => {
    const { person, setUsername, logIn } = setup();
    const sam = await person("cross-names@example.com");
    await setUsername(sam, "cross_names");
    for (let i = 0; i < 3; i++) await logIn(sam.email, WRONG);
    for (let i = 0; i < 2; i++) await logIn("cross_names", WRONG);

    const byEmail = await logIn(sam.email, PASSWORD);
    const byName = await logIn("cross_names", PASSWORD);

    expect([byEmail.status, await errorCode(byEmail)]).toEqual([422, "login_failed"]);
    expect([byName.status, await errorCode(byName)]).toEqual([422, "login_failed"]);
  });

  it("Given one failed username login through the API, when `identity.login_attempts` is read, then it counts one failure, not two", async () => {
    const { person, setUsername, logIn } = setup();
    const sam = await person("one-key@example.com");
    await setUsername(sam, "one_key");
    await db.admin`delete from identity.login_attempts`;

    const response = await logIn("one_key", WRONG);

    const rows = await db.admin`select name_hmac from identity.login_attempts`;
    expect(response.status).toBe(422);
    expect(rows.map((row) => row.name_hmac)).toEqual([accountKey(sam.userId)]);
  });

  it("Given a locked account, when its owner resets the password by emailed code, then the new password logs in at once by email and by username", async () => {
    const { person, setUsername, logIn, send, lastCode, later } = setup();
    const sam = await person("reset-account@example.com");
    await setUsername(sam, "reset_account");
    for (let i = 0; i < 3; i++) await logIn(sam.email, WRONG);
    for (let i = 0; i < 2; i++) await logIn("reset_account", WRONG);
    const lockedBefore = await logIn(sam.email, PASSWORD);
    later(31);

    await send("POST", "/auth/password-resets", { name: sam.email });
    const reset = await send("POST", "/auth/password-resets/confirm", {
      name: sam.email,
      code: lastCode(sam.email),
      password: NEW_PASSWORD,
    });
    const byEmail = await logIn(sam.email, NEW_PASSWORD);
    const byName = await logIn("reset_account", NEW_PASSWORD);

    expect(lockedBefore.status).toBe(422);
    expect(reset.status).toBe(200);
    expect(byEmail.status).toBe(200);
    expect(byName.status).toBe(200);
  });

  it("Given a locked account, when the owner's username is changed, then the lock still holds for the new username until 15 minutes after the 5th failure", async () => {
    const { person, setUsername, lock, logIn } = setup();
    const sam = await person("rename-lock@example.com");
    await setUsername(sam, "rename_old");
    await lock("rename_old");
    await db.admin`update identity.users set username = 'rename_new' where id = ${sam.userId}`;

    const stillLocked = await logIn("rename_new", PASSWORD);
    await db.admin`
      update identity.login_attempts set at = at - interval '15 minutes'
       where name_hmac = ${accountKey(sam.userId)}`;
    const afterWindow = await logIn("rename_new", PASSWORD);

    expect([stillLocked.status, await errorCode(stillLocked)]).toEqual([422, "login_failed"]);
    expect(afterWindow.status).toBe(200);
  });

  it("Given a lockout, when its stored rows and the logs are read, then they hold only HMACs (server secret), never the typed name, the user id or the IP", async () => {
    const { person, setUsername, lock, lines } = setup();
    const sam = await person("only-hmacs@example.com");
    await setUsername(sam, "only_hmacs");
    await db.admin`delete from identity.login_attempts`;

    await lock("only_hmacs");

    const rows = await db.admin`select * from identity.login_attempts`;
    const written = JSON.stringify([rows, lines]);
    expect(rows).toHaveLength(5);
    for (const row of rows) {
      expect(row.name_hmac).toBe(accountKey(sam.userId));
      expect(row.ip_hmac).toMatch(/^[0-9a-f]{64}$/);
    }
    expect(written).not.toContain("only_hmacs");
    expect(written).not.toContain("only-hmacs@example.com");
    expect(written).not.toContain(sam.userId);
    expect(written).not.toMatch(/10\.37\.\d+\.1/);
  });

  // IP cap

  it("Given 29 wrong tries from one IP, when 5 tries for 5 different names come from that IP at once, then at most 1 more try is taken and the rest answer 429 `rate_limited`", async () => {
    // A few rounds, each from its own IP: one lucky interleave must not hide a soft cap.
    const rounds: { statuses: number[]; tries: number }[] = [];

    for (let round = 0; round < 3; round++) {
      const { logIn } = setup();
      await db.admin`delete from identity.login_attempts`;
      for (let i = 0; i < 29; i++) await logIn(`ip-cap-${round}-${i}@example.com`, WRONG);
      const answers = await Promise.all(
        Array.from({ length: 5 }, (_, i) => logIn(`ip-race-${round}-${i}@example.com`, WRONG)),
      );
      const [row] = await db.admin`
        select count(distinct try_id)::int as n from identity.login_attempts`;
      rounds.push({ statuses: answers.map((answer) => answer.status), tries: Number(row?.n) });
    }

    for (const { statuses, tries } of rounds) {
      expect(statuses.filter((status) => status === 422).length).toBeLessThanOrEqual(1);
      expect(statuses.filter((status) => status !== 422).every((status) => status === 429)).toBe(
        true,
      );
      expect(tries).toBeLessThanOrEqual(30);
    }
  });

  it("Given 30 wrong tries from one IP within 15 minutes, when a try for a new name comes, then it answers 429 `rate_limited` and takes no row", async () => {
    const { logIn } = setup();
    await db.admin`delete from identity.login_attempts`;
    for (let i = 0; i < 30; i++) await logIn(`ip-full-${i}@example.com`, WRONG);
    const before = await loginAttemptCount();

    const response = await logIn("ip-full-new@example.com", WRONG);

    expect([response.status, await errorCode(response)]).toEqual([429, "rate_limited"]);
    expect(await loginAttemptCount()).toBe(before);
  });

  // Limit names in the log

  it("Given the per-IP cap is full, when `PUT /v1/me/username` is called, then it answers 429 `rate_limited` and the log names the limit `login_per_ip`", async () => {
    const { person, logIn, setUsername, lines } = setup();
    const sam = await person("ip-full-name@example.com");
    for (let i = 0; i < 30; i++) await logIn(`ip-name-${i}@example.com`, WRONG);

    const response = await setUsername(sam, "ip_full_name");

    const limits = lines.map((line) => line.fields?.limit).filter(Boolean);
    expect([response.status, await errorCode(response)]).toEqual([429, "rate_limited"]);
    expect(limits.at(-1)).toBe("login_per_ip");
  });
});

// Spec: agent-os/specs/2026-12-23-0042-login-person-name (API, Permissions)
describe("Login answers the person's name on the real database (B483)", () => {
  it("Given the real database, when a person asks, then `name` is their own `identity.users` name (read as the caller)", async () => {
    const { person, send } = setup();
    const avi = await person("avi@b483.example.com", { name: "Avi Cohen" });
    await db.admin`update identity.users set name = 'Avi Levi', phone = '+972501234567' where id = ${avi.userId}`;

    const response = await send("GET", "/v1/me/login", undefined, avi.token);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      email: avi.email,
      username: null,
      name: "Avi Levi",
      phone: "+972501234567",
    });
  });

  // An owner may read their techs' rows, so row security alone does not pick the right name.
  it("Given two people, when each asks `GET /v1/me/login`, then each gets only their own name", async () => {
    const { person, send } = setup();
    const owner = await person("owner@b483.example.com", { name: "Olive Owner" });
    const tech = await person("tech@b483.example.com", { name: "Tess Tech" });
    const businessId = randomUUID();
    const created = await send(
      "POST",
      "/v1/businesses",
      { id: businessId, name: "Key Pro", timeZone: "America/Chicago", tradePack: "locksmith" },
      owner.token,
    );
    await db.admin`
      insert into identity.memberships (business_id, user_id, role_id)
      select ${businessId}, ${tech.userId}, id from identity.roles
       where business_id = ${businessId} and key = 'technician'`;

    const ofOwner = await send("GET", "/v1/me/login", undefined, owner.token);
    const ofTech = await send("GET", "/v1/me/login", undefined, tech.token);

    expect(created.status).toBe(201);
    expect(await ofOwner.json()).toMatchObject({ email: owner.email, name: "Olive Owner" });
    expect(await ofTech.json()).toMatchObject({ email: tech.email, name: "Tess Tech" });
  });
});
