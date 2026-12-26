// B37 acceptance: password login, lockout and Me > Login & security, through the HTTP routes.
// Specs: agent-os/specs/2026-12-13-0840-login (acceptance.md, "Email or username and password
// API") and agent-os/specs/2026-12-15-0510-login-without-sms (acceptance.md "Log in", "Forgot
// password" 8 to 11, the `email_change` confirm line, Phone rules line 3; shape.md "B37 build").
// Lines that need the real database (sessions, audit rows, stored HMACs) are in
// password-logins.routes.db.test.ts and supabase/tests/password_login.sql.
// B510 lines (a failed email change send): agent-os/specs/2026-12-23-1231-email-change-same-answer
// B555 lines (the safe reason): agent-os/specs/2026-12-23-2047-links-out-of-logs
// B411 lines on the email change and the shared IP cap: agent-os/specs/2026-12-22-2104-email-code-caps
// B585 lines (5 email changes a day per person): agent-os/specs/2026-12-24-0641-email-change-limit
//
// What these tests need from the build (written red first):
// - AppDeps `loginAttempts` (the lockout store) and `reservedNamesHmacSecret`
// - identity door: `createMemoryLoginAttemptStore()`; `createMemoryUserLoginStore` keeps
//   usernames, reserved names and pending emails for the people sign up made
// - the routes logInWithPassword, getMyLogin, changePassword, requestEmailChange,
//   confirmEmailChange and setUsername (packages/shared/src/contract/identity.ts)

import { createHmac } from "node:crypto";
import type { ApiError } from "@jovi/shared";
import * as argon2 from "@node-rs/argon2";
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { createApp } from "../../../../app";
import { createFakeSessionMinter } from "../../../../integrations/auth-session";
import {
  createFakeEmailSender,
  type EmailMessage,
  type EmailSender,
  EmailSendFailed,
} from "../../../../integrations/email";
import {
  createPwnedPasswords,
  type LeakedPasswords,
} from "../../../../integrations/leaked-passwords";
import { createFakeDb } from "../../../../platform/db";
import { rejectAllTokens } from "../../../../platform/http";
import type { LogFields, Logger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";
import { createMemoryRateLimits, type RateLimits } from "../../../../platform/rate-limit";
import { letItRun, noWait } from "../../../../platform/testing";
import {
  createMemoryEmailCodeStore,
  createMemoryLoginAttemptStore,
  createMemoryUserLoginStore,
  createPasswordHasher,
} from "../../index";

// Spies on the real Argon2 calls: "before any hashing" and "the dummy hash compare runs".
vi.mock("@node-rs/argon2", async (importOriginal) => {
  const real = await importOriginal<typeof import("@node-rs/argon2")>();
  return { ...real, hash: vi.fn(real.hash), verify: vi.fn(real.verify) };
});

const LIMITS_SECRET = "test-limits-hmac-secret-0123456789abcdef";
const RESERVED_SECRET = "test-reserved-names-hmac-secret-0123456789";
const NOW = Date.parse("2026-12-19T15:00:00Z");
const PASSWORD = "blue-van-keys-42";
const NEW_PASSWORD = "red-truck-locks-77";
const LEAKED = "password1234";
const WRONG = "not-the-password-0";
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const CODE = /\b(\d{6})\b/;

const at = (ms: number) => vi.setSystemTime(ms);

/** The leaked-passwords port: a fixed list, and a switch for a failed range lookup. */
function fakeLeakedPasswords(leaked: string[] = [LEAKED]) {
  const state = { down: false };
  return {
    state,
    async isLeaked(password: string) {
      if (state.down) throw new Error("range lookup failed");
      return leaked.includes(password);
    },
  };
}

interface Person {
  userId: string;
  email: string;
  token: string;
}

/** A logger that keeps every line, to read the `limit` a refusal names (B274). */
function captureLogger() {
  const lines: { message: string; fields: LogFields | undefined }[] = [];
  const make = (bound: LogFields): Logger => {
    const write = (message: string, fields?: LogFields): void => {
      lines.push({ message, fields: { ...bound, ...fields } });
    };
    return {
      debug: write,
      info: write,
      warn: write,
      error: write,
      fatal: write,
      child: (fields) => make({ ...bound, ...fields }),
    };
  };
  return { logger: make({}), lines };
}

function setup(
  options: {
    leakedPasswords?: LeakedPasswords;
    /** Wraps the fake vendor, to fail or hang a send. */
    vendor?: (fake: EmailSender) => EmailSender;
    sleep?: (ms: number) => Promise<void>;
    rateLimits?: RateLimits;
  } = {},
) {
  const captured = captureLogger();
  const email = createFakeEmailSender();
  const minter = createFakeSessionMinter({ users: [] });
  const codes = createMemoryEmailCodeStore();
  const logins = createMemoryUserLoginStore([]);
  const attempts = createMemoryLoginAttemptStore();
  const leaked = fakeLeakedPasswords();
  const errorReporter = createFakeErrorReporter();
  const app = createApp({
    logger: captured.logger,
    errorReporter,
    // A bearer is one of the fake minter's access tokens, with its session id (the JWT claim).
    verifyToken: async (token) => {
      const session = minter.sessionOf(token);
      if (!session) return rejectAllTokens(token);
      return { userId: session.userId, businesses: {}, sessionId: session.sessionId };
    },
    db: createFakeDb(() => []),
    email: options.vendor?.(email) ?? email,
    sessionMinter: minter,
    emailCodes: codes,
    userLogins: logins,
    loginAttempts: attempts,
    leakedPasswords: options.leakedPasswords ?? leaked,
    trustedProxyCount: 1,
    limitsHmacSecret: LIMITS_SECRET,
    sleep: options.sleep ?? noWait,
    reservedNamesHmacSecret: RESERVED_SECRET,
    ...(options.rateLimits && { rateLimits: options.rateLimits }),
  });
  // Each sign up its own IP, so the code limits of setup never touch a test's own calls.
  let setupIp = 0;
  const send = (
    method: string,
    path: string,
    body: unknown,
    { ip = "1.2.3.4", token }: { ip?: string; token?: string } = {},
  ) =>
    app.request(path, {
      method,
      headers: {
        "content-type": "application/json",
        "x-forwarded-for": ip,
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  /** The code in the newest email to this address. */
  const lastCode = (to: string) =>
    email.sent
      .filter((m) => m.to === to)
      .at(-1)
      ?.text.match(CODE)?.[1] ?? "no code sent";
  /**
   * A person made through sign up (B132), with a password and a session. Made 2 hours before the
   * test's clock, so its sign up code never counts toward the test's resend wait or address caps.
   */
  const person = async (
    address: string,
    more: { phone?: string; name?: string } = {},
  ): Promise<Person> => {
    const now = Date.now();
    at(now - 2 * HOUR);
    setupIp += 1;
    const ip = `10.9.${setupIp}.1`;
    await send("POST", "/auth/sign-up/codes", { email: address }, { ip });
    const answer = await send(
      "POST",
      "/auth/sign-up",
      { email: address, code: lastCode(address), password: PASSWORD, name: "Sam", ...more },
      { ip },
    );
    at(now);
    if (answer.status !== 201) throw new Error(`sign up answered ${answer.status}`);
    const { session } = (await answer.json()) as { session: { accessToken: string } };
    return { userId: minter.minted.at(-1) ?? "", email: address, token: session.accessToken };
  };
  const logIn = (name: string, password: string, ip = "1.2.3.4") =>
    send("POST", "/auth/password-logins", { name, password }, { ip });
  const myLogin = (who: Person) => send("GET", "/v1/me/login", undefined, { token: who.token });
  const changePassword = (who: Person, currentPassword: string, newPassword: string) =>
    send("POST", "/v1/me/password", { currentPassword, newPassword }, { token: who.token });
  const setUsername = (who: Person, username: string, currentPassword = PASSWORD) =>
    send("PUT", "/v1/me/username", { username, currentPassword }, { token: who.token });
  const askEmailChange = (who: Person, newEmail: string, currentPassword = PASSWORD) =>
    send("POST", "/v1/me/email", { newEmail, currentPassword }, { token: who.token });
  const confirmEmailChange = (who: Person, newEmail: string, code: string) =>
    send("POST", "/v1/me/email/confirm", { newEmail, code }, { token: who.token });
  /** Five wrong passwords for one typed name: it is locked for 15 minutes from the 5th. */
  const lock = async (name: string) => {
    for (let i = 0; i < 5; i++) await logIn(name, WRONG, `10.8.0.${i + 1}`);
  };
  return {
    send,
    lastCode,
    person,
    logIn,
    myLogin,
    changePassword,
    setUsername,
    askEmailChange,
    confirmEmailChange,
    lock,
    email,
    minter,
    codes,
    logins,
    leaked,
    attempts,
    lines: captured.lines,
    errorReporter,
  };
}

const errorOf = async (response: Response) => ((await response.json()) as ApiError).error;
/** An error answer without its own requestId, to compare two answers. */
const sameShape = async (response: Response) => {
  // A 200 has no error: its status alone, so a wrong success fails on the compare.
  const { requestId: _requestId, ...rest } = (await errorOf(response)) ?? {};
  return { status: response.status, ...rest };
};
const hashCalls = () => vi.mocked(argon2.hash).mock.calls.length;
const verifyCalls = () => vi.mocked(argon2.verify).mock.calls.length;
const loggedInAs = async (response: Response, minted: string[]) => ({
  status: response.status,
  user: response.status === 200 ? minted.at(-1) : null,
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  at(NOW);
  vi.mocked(argon2.hash).mockClear();
  vi.mocked(argon2.verify).mockClear();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("Email or username and password API (B37, login spec)", () => {
  it("Given a new password under 10 characters, when it is saved, then it is refused", async () => {
    const { person, changePassword, logIn } = setup();
    const sam = await person("sam@example.com");

    const response = await changePassword(sam, PASSWORD, "short-1");

    expect(response.status).toBe(422);
    expect((await errorOf(response)).code).toBe("password_rejected");
    expect((await logIn(sam.email, PASSWORD)).status).toBe(200);
  });

  it("Given a password over 128 characters, when it is saved or used to log in, then it is refused before any hashing", async () => {
    const { person, changePassword, logIn } = setup();
    const sam = await person("sam@example.com");
    const long = "k".repeat(129);
    const hashesBefore = hashCalls();

    const saved = await changePassword(sam, PASSWORD, long);
    const hashesAfterSave = hashCalls();
    const verifiesBeforeLogIn = verifyCalls();
    const loggedIn = await logIn(sam.email, long);

    expect(saved.status).toBe(422);
    expect((await errorOf(saved)).code).toBe("password_rejected");
    expect(hashesAfterSave).toBe(hashesBefore);
    expect(loggedIn.status).toBe(422);
    expect((await errorOf(loggedIn)).code).toBe("login_failed");
    expect(verifyCalls()).toBe(verifiesBeforeLogIn);
    expect(hashCalls()).toBe(hashesBefore);
  });

  it("Given a new password on the leaked list, when it is saved, then it is refused", async () => {
    const { person, changePassword, logIn } = setup();
    const sam = await person("sam@example.com");

    const response = await changePassword(sam, PASSWORD, LEAKED);

    expect(response.status).toBe(422);
    expect((await errorOf(response)).code).toBe("password_rejected");
    expect((await logIn(sam.email, LEAKED)).status).toBe(422);
  });

  it("Given the leaked-password lookup fails, when a password is saved, then the save is refused with a try-again message (fail closed)", async () => {
    const { person, changePassword, logIn, leaked } = setup();
    const sam = await person("sam@example.com");
    leaked.state.down = true;

    const response = await changePassword(sam, PASSWORD, NEW_PASSWORD);

    const error = await errorOf(response);
    expect(response.status).toBe(503);
    expect(error.code).toBe("auth_unavailable");
    expect(error.message).toMatch(/try again/i);
    expect((await logIn(sam.email, PASSWORD)).status).toBe(200);
    expect((await logIn(sam.email, NEW_PASSWORD)).status).toBe(422);
  });

  it('Given a username outside 3 to 30 letters, digits, "." or "_", when it is saved, then it is refused', async () => {
    const { person, setUsername, myLogin } = setup();
    const sam = await person("sam@example.com");
    const fine = await setUsername(sam, "sam.lee_2");

    const answers = [];
    for (const name of ["ab", "a".repeat(31), "sam-lee", "sam lee", "sam@lee", "5125550214"]) {
      const response = await setUsername(sam, name);
      answers.push(`${response.status} ${(await errorOf(response)).code}`);
    }

    expect(fine.status).toBe(200);
    expect(answers).toEqual(Array(6).fill("400 validation_failed"));
    expect(await (await myLogin(sam)).json()).toEqual({
      email: sam.email,
      username: "sam.lee_2",
      name: "Sam",
      phone: null,
    });
  });

  it('Given a username "Sam", when it is saved, then it is stored as "sam" and "sam" is taken', async () => {
    const { person, setUsername, logIn, minter } = setup();
    const sam = await person("sam@example.com");
    const lee = await person("lee@example.com");

    const saved = await setUsername(sam, "Sam");
    const taken = await setUsername(lee, "sam");
    const loggedIn = await logIn("sam", PASSWORD);

    expect(saved.status).toBe(200);
    expect(await saved.json()).toEqual({ email: sam.email, username: "sam" });
    expect(taken.status).toBe(409);
    expect((await errorOf(taken)).code).toBe("username_taken");
    expect(await loggedInAs(loggedIn, minter.minted)).toEqual({ status: 200, user: sam.userId });
  });

  it("Given a person changed their username, when another person picks the old one, then it is refused", async () => {
    const { person, setUsername } = setup();
    const sam = await person("sam@example.com");
    const lee = await person("lee@example.com");
    await setUsername(sam, "sam_old");
    const changed = await setUsername(sam, "sam_new");

    const response = await setUsername(lee, "sam_old");

    expect(changed.status).toBe(200);
    expect(response.status).toBe(409);
    expect((await errorOf(response)).code).toBe("username_taken");
  });

  it("Given a person changed their username, when they pick their own old one again, then it is saved", async () => {
    const { person, setUsername, logIn, minter } = setup();
    const sam = await person("sam@example.com");
    await setUsername(sam, "sam_old");
    await setUsername(sam, "sam_new");

    const response = await setUsername(sam, "sam_old");
    const loggedIn = await logIn("sam_old", PASSWORD);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ email: sam.email, username: "sam_old" });
    expect(await loggedInAs(loggedIn, minter.minted)).toEqual({ status: 200, user: sam.userId });
  });

  it("Given a lockout that started 15 minutes ago, when the right password is sent, then it works", async () => {
    const { person, logIn, lock } = setup();
    const sam = await person("sam@example.com");
    await lock(sam.email);

    at(NOW + 14 * MINUTE);
    const stillLocked = await logIn(sam.email, PASSWORD);
    at(NOW + 15 * MINUTE);
    const response = await logIn(sam.email, PASSWORD);

    expect(stillLocked.status).toBe(422);
    expect(response.status).toBe(200);
  });

  // Line 18, as the emailed code (choice 5): the code replaces the verify link.
  it("Given an added email, when the person opens the link (types the emailed code, choice 5), then the email logs in from then on", async () => {
    const { person, askEmailChange, confirmEmailChange, lastCode, logIn, minter } = setup();
    const sam = await person("sam@example.com");
    await askEmailChange(sam, "sam@work.example.com");

    const confirmed = await confirmEmailChange(
      sam,
      "sam@work.example.com",
      lastCode("sam@work.example.com"),
    );
    const byNew = await logIn("sam@work.example.com", PASSWORD);
    const byOld = await logIn(sam.email, PASSWORD);

    expect(confirmed.status).toBe(200);
    expect(await confirmed.json()).toEqual({ email: "sam@work.example.com", username: null });
    expect(await loggedInAs(byNew, minter.minted)).toEqual({ status: 200, user: sam.userId });
    expect(byOld.status).toBe(422);
  });

  // Line 20, as the emailed code (choice 5): the code works only for the person who asked.
  it("Given an email verify link (an email change code), when another logged-in user opens it, then it fails", async () => {
    const { person, askEmailChange, confirmEmailChange, lastCode, myLogin } = setup();
    const sam = await person("sam@example.com");
    const lee = await person("lee@example.com");
    const asked = await askEmailChange(sam, "new@example.com");

    const response = await confirmEmailChange(lee, "new@example.com", lastCode("new@example.com"));

    expect(asked.status).toBe(202);
    expect(response.status).toBe(422);
    expect((await errorOf(response)).code).toBe("code_invalid");
    expect(await (await myLogin(lee)).json()).toEqual({
      email: lee.email,
      username: null,
      name: "Sam",
      phone: null,
    });
  });

  // Line 19, as the emailed code (choice 5): an `email_change` code lives 10 minutes, once.
  it("Given an email verify link (an email change code) older than 10 minutes or already used, when it is opened, then it fails", async () => {
    const { person, askEmailChange, confirmEmailChange, lastCode, myLogin } = setup();
    const sam = await person("sam@example.com");
    await askEmailChange(sam, "late@example.com");
    const lateCode = lastCode("late@example.com");
    at(NOW + 10 * MINUTE + 1000);
    const late = await confirmEmailChange(sam, "late@example.com", lateCode);
    await askEmailChange(sam, "once@example.com");
    const onceCode = lastCode("once@example.com");
    const first = await confirmEmailChange(sam, "once@example.com", onceCode);
    const again = await confirmEmailChange(sam, "once@example.com", onceCode);

    expect(late.status).toBe(422);
    expect((await errorOf(late)).code).toBe("code_invalid");
    expect(first.status).toBe(200);
    expect(again.status).toBe(422);
    expect((await errorOf(again)).code).toBe("code_invalid");
    expect(await (await myLogin(sam)).json()).toEqual({
      email: "once@example.com",
      username: null,
      name: "Sam",
      phone: null,
    });
  });

  it("Given an email already used by another user, when it is added, then the answer is the same as for a free email", async () => {
    const { person, askEmailChange, email } = setup();
    const sam = await person("sam@example.com");
    await person("lee@example.com");
    const sentBefore = email.sent.length;

    const taken = await askEmailChange(sam, "lee@example.com");
    const free = await askEmailChange(sam, "free@example.com");

    expect(taken.status).toBe(202);
    expect(free.status).toBe(202);
    expect(await taken.json()).toEqual(await free.json());
    expect(email.sent.slice(sentBefore).map((m) => m.to)).toEqual(["free@example.com"]);
  });

  // Line 22, as the emailed code (choice 5): the first to confirm owns the address.
  it("Given two people added the same email, when one verifies first, then that one owns it and the other link (code) stops working", async () => {
    const { person, askEmailChange, confirmEmailChange, email, myLogin } = setup();
    const sam = await person("sam@example.com");
    const lee = await person("lee@example.com");
    const shared = "shared@example.com";
    await askEmailChange(sam, shared);
    const samCode =
      email.sent
        .filter((m) => m.to === shared)
        .at(-1)
        ?.text.match(CODE)?.[1] ?? "";
    at(NOW + 31_000);
    await askEmailChange(lee, shared);
    const leeCode =
      email.sent
        .filter((m) => m.to === shared)
        .at(-1)
        ?.text.match(CODE)?.[1] ?? "";

    const leeFirst = await confirmEmailChange(lee, shared, leeCode);
    const samLater = await confirmEmailChange(sam, shared, samCode);

    expect(leeFirst.status).toBe(200);
    expect(samLater.status).toBe(422);
    expect((await errorOf(samLater)).code).toBe("code_invalid");
    expect(await (await myLogin(sam)).json()).toEqual({
      email: sam.email,
      username: null,
      name: "Sam",
      phone: null,
    });
    expect(await (await myLogin(lee)).json()).toEqual({
      email: shared,
      username: null,
      name: "Sam",
      phone: null,
    });
  });

  // Line 23, as the emailed code (choice 5): a pending email is never shown or a login name.
  it("Given a pending email, when the account is shown or the email is used to log in, then it is not shown and does not log in", async () => {
    const { person, askEmailChange, myLogin, logIn } = setup();
    const sam = await person("sam@example.com");
    const asked = await askEmailChange(sam, "pending@example.com");

    const shown = await myLogin(sam);
    const loggedIn = await logIn("pending@example.com", PASSWORD);

    const text = await shown.text();
    expect(asked.status).toBe(202);
    expect(shown.status).toBe(200);
    expect(JSON.parse(text)).toEqual({
      email: sam.email,
      username: null,
      name: "Sam",
      phone: null,
    });
    expect(text).not.toContain("pending");
    expect(loggedIn.status).toBe(422);
    expect((await errorOf(loggedIn)).code).toBe("login_failed");
  });

  it("Given wrong passwords for one typed name from 5 different IPs, when the 6th comes within 15 minutes, then it is refused", async () => {
    const { person, logIn } = setup();
    const sam = await person("sam@example.com");
    for (const ip of ["2.0.0.1", "2.0.0.2", "2.0.0.3", "2.0.0.4", "2.0.0.5"]) {
      await logIn(sam.email, WRONG, ip);
    }

    at(NOW + 14 * MINUTE);
    const response = await logIn(sam.email, PASSWORD, "2.0.0.6");

    expect(response.status).toBe(422);
    expect((await errorOf(response)).code).toBe("login_failed");
  });

  it("Given a username login, when the API answers, then the answer never holds the user's email or phone", async () => {
    const { person, setUsername, logIn } = setup();
    const sam = await person("sam@example.com", { phone: "+15125550214" });
    await setUsername(sam, "sam");

    const response = await logIn("sam", PASSWORD);

    const text = await response.text();
    expect(response.status).toBe(200);
    expect(Object.keys(JSON.parse(text))).toEqual(["session"]);
    expect(text).not.toMatch(/example|@|5125550214/);
  });

  it('Given wrong tries typed as "Sam", "sam" and " sam ", when they are counted, then they share one counter', async () => {
    const { person, setUsername, logIn } = setup();
    const sam = await person("sam@example.com");
    await setUsername(sam, "sam");
    const typed = ["Sam", "sam", " sam ", "Sam", " sam "];
    for (const [i, name] of typed.entries()) await logIn(name, WRONG, `3.0.0.${i + 1}`);

    const response = await logIn("sam", PASSWORD, "3.0.0.9");

    expect(response.status).toBe(422);
    expect((await errorOf(response)).code).toBe("login_failed");
  });

  it("Given a saved password, when its hash is read, then it is Argon2id with at least 19 MiB memory and 2 passes", async () => {
    const { person, changePassword, logins } = setup();
    const sam = await person("sam@example.com");

    const response = await changePassword(sam, PASSWORD, NEW_PASSWORD);

    const hash = logins.logins.find((row) => row.userId === sam.userId)?.passwordHash ?? "";
    const [, memory, passes] = hash.match(/^\$argon2id\$v=19\$m=(\d+),t=(\d+),p=\d+\$/) ?? [];
    expect(response.status).toBe(204);
    expect(await createPasswordHasher().verify(hash, NEW_PASSWORD)).toBe(true);
    expect(Number(memory)).toBeGreaterThanOrEqual(19_456);
    expect(Number(passes)).toBeGreaterThanOrEqual(2);
  });

  it("Given a leaked-password check, when the port is called, then it gets only the first 5 characters of the SHA-1 hash", async () => {
    const urls: string[] = [];
    const fetch = (async (input: string | URL | Request) => {
      urls.push(String(input));
      return new Response("0000000000000000000000000000000000A:0\n", { status: 200 });
    }) as typeof globalThis.fetch;
    const { person, changePassword } = setup({
      leakedPasswords: createPwnedPasswords({ fetch }),
    });
    const sam = await person("sam@example.com");
    urls.length = 0;

    const response = await changePassword(sam, PASSWORD, NEW_PASSWORD);

    expect(response.status).toBe(204);
    expect(urls).toHaveLength(1);
    expect(urls[0]).toMatch(/\/range\/[0-9A-F]{5}$/);
  });

  it("Given a locked name, an unknown name and a wrong password, when each login answers, then the status, body and message are the same", async () => {
    const { person, logIn, lock } = setup();
    const sam = await person("sam@example.com");
    const lee = await person("lee@example.com");
    await lock(lee.email);

    const locked = await sameShape(await logIn(lee.email, PASSWORD));
    const unknown = await sameShape(await logIn("nobody@example.com", PASSWORD));
    const wrong = await sameShape(await logIn(sam.email, WRONG));

    expect(wrong).toMatchObject({ status: 422, code: "login_failed" });
    expect(locked).toEqual(wrong);
    expect(unknown).toEqual(wrong);
  });

  it("Given a person with a password, when they log in with their email and password, then they are logged in", async () => {
    const { person, logIn, minter } = setup();
    const sam = await person("sam@example.com");

    const response = await logIn(" Sam@Example.com ", PASSWORD);

    const body = (await response.clone().json()) as { session?: object };
    expect(await loggedInAs(response, minter.minted)).toEqual({ status: 200, user: sam.userId });
    expect(Object.keys(body.session ?? {}).sort()).toEqual([
      "accessToken",
      "expiresAt",
      "refreshToken",
    ]);
  });

  it("Given a person with a username, when they log in with the username and password, then they are logged in as the same user", async () => {
    const { person, setUsername, logIn, minter } = setup();
    const sam = await person("sam@example.com");
    await setUsername(sam, "sam_lee");

    const byName = await logIn("sam_lee", PASSWORD);
    const nameUser = minter.minted.at(-1);
    const byEmail = await logIn(sam.email, PASSWORD);

    expect(byName.status).toBe(200);
    expect(byEmail.status).toBe(200);
    expect(nameUser).toBe(sam.userId);
    expect(minter.minted.at(-1)).toBe(sam.userId);
  });

  it("Given an unknown username or a locked name, when a login is tried, then the dummy hash compare runs, as for a known one", async () => {
    const { person, logIn, lock } = setup();
    const sam = await person("sam@example.com");
    const lee = await person("lee@example.com");
    await lock(lee.email);

    const counted = [];
    for (const name of [sam.email, "nobody_here", lee.email]) {
      const before = verifyCalls();
      await logIn(name, WRONG, "4.0.0.1");
      counted.push(verifyCalls() - before);
    }

    expect(counted).toEqual([1, 1, 1]);
  });

  // Line 38, as the emailed code (choice 5): an address not yet confirmed never logs in.
  it("Given an added email not yet verified, when it is used to log in, then it is refused with the neutral message", async () => {
    const { person, askEmailChange, logIn } = setup();
    const sam = await person("sam@example.com");
    await askEmailChange(sam, "notyet@example.com");

    const pending = await sameShape(await logIn("notyet@example.com", PASSWORD));
    const unknown = await sameShape(await logIn("nobody@example.com", PASSWORD));

    expect(pending).toMatchObject({ status: 422, code: "login_failed" });
    expect(pending).toEqual(unknown);
  });

  it("Given 5 wrong tries on one email or username, when a 6th comes within 15 minutes, then it is refused with the same neutral message, whether the account exists or not", async () => {
    const { person, logIn, lock } = setup();
    const sam = await person("sam@example.com");
    await lock(sam.email);
    await lock("ghost_name");

    at(NOW + 10 * MINUTE);
    const real = await sameShape(await logIn(sam.email, PASSWORD, "4.0.0.2"));
    const ghost = await sameShape(await logIn("ghost_name", PASSWORD, "4.0.0.3"));

    expect(real).toMatchObject({ status: 422, code: "login_failed" });
    expect(ghost).toEqual(real);
  });

  it("Given a username taken by a live user, when another person picks it, then it is refused", async () => {
    const { person, setUsername, myLogin } = setup();
    const sam = await person("sam@example.com");
    const lee = await person("lee@example.com");
    await setUsername(sam, "locksmith");

    const response = await setUsername(lee, "locksmith");

    expect(response.status).toBe(409);
    expect((await errorOf(response)).code).toBe("username_taken");
    expect(await (await myLogin(lee)).json()).toEqual({
      email: lee.email,
      username: null,
      name: "Sam",
      phone: null,
    });
  });

  it("Given 20 username checks from one person in a minute, when the 21st comes, then it is refused", async () => {
    const { person, setUsername } = setup();
    const sam = await person("sam@example.com");
    const lee = await person("lee@example.com");
    await setUsername(sam, "taken_one");

    const answers = [];
    for (let i = 0; i < 20; i++) answers.push((await setUsername(lee, "taken_one")).status);
    const response = await setUsername(lee, "free_one");

    expect(answers).toEqual(Array(20).fill(409));
    expect(response.status).toBe(429);
    expect((await errorOf(response)).code).toBe("rate_limited");
  });

  it("Given 30 wrong password logins from one IP in 15 minutes, when the 31st comes, then it is refused", async () => {
    const { person, logIn } = setup();
    const sam = await person("sam@example.com");
    const answers = [];
    for (let i = 0; i < 30; i++) {
      answers.push((await logIn(`nobody${i}@example.com`, WRONG, "6.6.6.6")).status);
    }

    at(NOW + 14 * MINUTE);
    const response = await logIn(sam.email, PASSWORD, "6.6.6.6");
    const otherIp = await logIn(sam.email, PASSWORD, "6.6.6.7");

    expect(answers).toEqual(Array(30).fill(422));
    expect(response.status).toBe(429);
    expect((await errorOf(response)).code).toBe("rate_limited");
    expect(otherIp.status).toBe(200);
  });
  it("Given one wrong current password for a person with an email and a username, when the per-IP cap counts it, then it counts once", async () => {
    const { person, setUsername, send, logIn } = setup();
    const sam = await person("sam@example.com");
    await setUsername(sam, "sam_keys");
    for (let i = 0; i < 28; i++) await logIn(`nobody${i}@example.com`, WRONG, "6.6.6.6");

    // Checked against both names (email and username): one failure for the IP, 29 of 30.
    const wrong = await send(
      "POST",
      "/v1/me/password",
      { currentPassword: WRONG, newPassword: NEW_PASSWORD },
      { ip: "6.6.6.6", token: sam.token },
    );
    const response = await logIn(sam.email, PASSWORD, "6.6.6.6");

    expect(wrong.status).toBe(422);
    expect(response.status).toBe(200);
  });
});

describe("Log in (B37, login without SMS)", () => {
  it('Given a locked name or an unknown name, when the login error shows, then it never says "locked" and offers "Forgot password" the same way (choice 4)', async () => {
    const { person, logIn, lock } = setup();
    const sam = await person("sam@example.com");
    await lock(sam.email);

    const locked = await errorOf(await logIn(sam.email, PASSWORD));
    const unknown = await errorOf(await logIn("nobody@example.com", PASSWORD));

    expect(locked.code).toBe("login_failed");
    expect(locked.message).toMatch(/forgot password/i);
    expect(locked.message).not.toMatch(/lock/i);
    expect(unknown.message).toBe(locked.message);
  });

  it("Given a logged-in person, when they change their password without the right current password, then it is refused with `login_failed` and nothing changes (choice 5)", async () => {
    const { person, changePassword, logIn } = setup();
    const sam = await person("sam@example.com");

    const response = await changePassword(sam, WRONG, NEW_PASSWORD);

    expect(response.status).toBe(422);
    expect((await errorOf(response)).code).toBe("login_failed");
    expect((await logIn(sam.email, PASSWORD)).status).toBe(200);
    expect((await logIn(sam.email, NEW_PASSWORD)).status).toBe(422);
  });

  it("Given a logged-in person, when they change their login email, then a code goes to the new address and the email changes only after that code and the current password (choice 5)", async () => {
    const { person, askEmailChange, confirmEmailChange, myLogin, lastCode, email } = setup();
    const sam = await person("sam@example.com");
    const to = "sam@new.example.com";

    const noPassword = await askEmailChange(sam, to, WRONG);
    const sentAfterWrong = email.sent.filter((m) => m.to === to).length;
    const asked = await askEmailChange(sam, to);
    const before = await (await myLogin(sam)).json();
    const confirmed = await confirmEmailChange(sam, to, lastCode(to));

    expect(noPassword.status).toBe(422);
    expect((await errorOf(noPassword)).code).toBe("login_failed");
    expect(sentAfterWrong).toBe(0);
    expect(asked.status).toBe(202);
    expect(lastCode(to)).toMatch(/^\d{6}$/);
    expect(before).toEqual({ email: sam.email, username: null, name: "Sam", phone: null });
    expect(confirmed.status).toBe(200);
    expect(await (await myLogin(sam)).json()).toEqual({
      email: to,
      username: null,
      name: "Sam",
      phone: null,
    });
  });

  it("Given a logged-in person, when they add a username, then the current password is needed (choice 5)", async () => {
    const { person, setUsername, myLogin } = setup();
    const sam = await person("sam@example.com");

    const wrong = await setUsername(sam, "sam_keys", WRONG);
    const afterWrong = await (await myLogin(sam)).json();
    const right = await setUsername(sam, "sam_keys", PASSWORD);

    expect(wrong.status).toBe(422);
    expect((await errorOf(wrong)).code).toBe("login_failed");
    expect(afterWrong).toEqual({ email: sam.email, username: null, name: "Sam", phone: null });
    expect(right.status).toBe(200);
    expect(await right.json()).toEqual({ email: sam.email, username: "sam_keys" });
  });

  it("Given a new email already used by another person, when it is added, then the answer is the same as for a free email (choice 3)", async () => {
    const { person, askEmailChange, email } = setup();
    const sam = await person("sam@example.com");
    const lee = await person("lee@example.com");
    const sentBefore = email.sent.length;

    const taken = await askEmailChange(sam, lee.email);
    const free = await askEmailChange(lee, "free@example.com");

    expect(taken.status).toBe(202);
    expect(await sameShapeOk(taken)).toEqual(await sameShapeOk(free));
    expect(email.sent.slice(sentBefore).map((m) => m.to)).toEqual(["free@example.com"]);
  });
});

/** A success answer's status and body, to compare two answers. */
const sameShapeOk = async (response: Response) => ({
  status: response.status,
  body: await response.json(),
});

describe("Forgot password and the lockout (B37)", () => {
  const askReset = (send: ReturnType<typeof setup>["send"], name: string, ip = "7.0.0.1") =>
    send("POST", "/auth/password-resets", { name }, { ip });
  const confirmReset = (
    send: ReturnType<typeof setup>["send"],
    name: string,
    code: string,
    ip = "7.0.0.1",
  ) =>
    send("POST", "/auth/password-resets/confirm", { name, code, password: NEW_PASSWORD }, { ip });

  it("Given a reset or a cleared lockout, when code counts are read, then send and try counts are not reset", async () => {
    const { person, lock, send, lastCode, codes, logIn } = setup();
    const sam = await person("sam@example.com");
    await lock(sam.email);
    await askReset(send, sam.email);
    await confirmReset(send, sam.email, lastCode(sam.email) === "000000" ? "111111" : "000000");
    const done = await confirmReset(send, sam.email, lastCode(sam.email));
    const rows = codes.codes.map((row) => ({ ...row }));
    const verifyCalls = codes.verifyAttempts.length;

    const unlocked = await logIn(sam.email, NEW_PASSWORD);
    at(NOW + 10_000);
    const again = await askReset(send, sam.email);

    expect(done.status).toBe(200);
    expect(unlocked.status).toBe(200);
    expect(codes.codes.map((row) => ({ ...row }))).toEqual(rows);
    expect(rows.at(-1)?.wrongTries).toBe(1);
    expect(codes.verifyAttempts).toHaveLength(verifyCalls);
    expect(again.status).toBe(429);
    expect((await errorOf(again)).code).toBe("resend_too_soon");
  });

  it("Given a locked name, when its owner resets by emailed code, then the new password logs in at once (choice 4)", async () => {
    const { person, setUsername, lock, send, lastCode, logIn, minter } = setup();
    const sam = await person("sam@example.com");
    await setUsername(sam, "sam");
    await lock(sam.email);
    await lock("sam");

    await askReset(send, "sam");
    const reset = await confirmReset(send, "sam", lastCode(sam.email));
    const byEmail = await logIn(sam.email, NEW_PASSWORD);
    const byName = await logIn("sam", NEW_PASSWORD);

    expect(reset.status).toBe(200);
    expect(await loggedInAs(byEmail, minter.minted)).toEqual({ status: 200, user: sam.userId });
    expect(await loggedInAs(byName, minter.minted)).toEqual({ status: 200, user: sam.userId });
  });

  it("Given a locked name with a proven email, when a reset is asked, then a `password_reset` code is sent like for any known name, and resend and per-address counts are the same locked or not (choice 4)", async () => {
    const { person, lock, send, email, logIn } = setup();
    const sam = await person("sam@example.com");
    const lee = await person("lee@example.com");
    await lock(sam.email);
    const lockedProof = await logIn(sam.email, PASSWORD, "7.0.0.9");
    const sentBefore = email.sent.length;

    const first = [
      await askReset(send, sam.email, "7.0.1.1"),
      await askReset(send, lee.email, "7.0.1.2"),
    ];
    at(NOW + 10_000);
    const again = [
      await askReset(send, sam.email, "7.0.1.3"),
      await askReset(send, lee.email, "7.0.1.4"),
    ];
    const perAddress = [];
    for (const to of [sam.email, lee.email]) {
      const answers = [];
      for (let i = 0; i < 5; i++) {
        at(NOW + (i + 1) * 31_000);
        answers.push((await askReset(send, to, `7.0.2.${i}`)).status);
      }
      perAddress.push(answers);
    }

    expect(lockedProof.status).toBe(422);
    expect(first.map((r) => r.status)).toEqual([202, 202]);
    expect(email.sent.slice(sentBefore, sentBefore + 2).map((m) => m.to)).toEqual([
      sam.email,
      lee.email,
    ]);
    expect(email.sent[sentBefore]?.text).toMatch(CODE);
    expect(await sameShape(again[0] as Response)).toEqual(await sameShape(again[1] as Response));
    expect(perAddress[0]).toEqual(perAddress[1]);
    expect(perAddress[0]).toEqual([202, 202, 202, 202, 429]);
  });
});

describe("Emailed codes and phone rules (B37)", () => {
  it("Given a `sign_up` or `password_reset` code, when it is used to confirm an email change, then the answer is `code_invalid`", async () => {
    const { person, send, lastCode, confirmEmailChange, myLogin } = setup();
    const sam = await person("sam@example.com");
    await send("POST", "/auth/sign-up/codes", { email: "free@example.com" }, { ip: "8.0.0.1" });
    await send("POST", "/auth/password-resets", { name: sam.email }, { ip: "8.0.0.2" });

    const bySignUpCode = await confirmEmailChange(
      sam,
      "free@example.com",
      lastCode("free@example.com"),
    );
    const byResetCode = await confirmEmailChange(sam, sam.email, lastCode(sam.email));

    expect(bySignUpCode.status).toBe(422);
    expect((await errorOf(bySignUpCode)).code).toBe("code_invalid");
    expect(byResetCode.status).toBe(422);
    expect((await errorOf(byResetCode)).code).toBe("code_invalid");
    expect(await (await myLogin(sam)).json()).toEqual({
      email: sam.email,
      username: null,
      name: "Sam",
      phone: null,
    });
  });

  it("Given a contact phone, when log in is tried with it, then it is not accepted as a name or proof (choice 6)", async () => {
    const { person, logIn } = setup();
    const sam = await person("sam@example.com", { phone: "+15125550214" });

    const byPhone = await sameShape(await logIn("+15125550214", PASSWORD));
    const byTyped = await sameShape(await logIn("(512) 555-0214", PASSWORD));
    const byDigits = await sameShape(await logIn("5125550214", PASSWORD));
    const byEmail = await logIn(sam.email, PASSWORD);

    expect(byPhone).toMatchObject({ status: 422, code: "login_failed" });
    expect(byTyped).toEqual(byPhone);
    expect(byDigits).toEqual(byPhone);
    expect(byEmail.status).toBe(200);
  });
});

describe("Code limits per purpose (B411)", () => {
  const FREE = "free@example.com";

  it("Given 5 sign up codes went to a free address in the last hour, when Dani asks to change her login email to it, then she gets 202 and the code goes out", async () => {
    const { person, send, askEmailChange, email } = setup();
    const dani = await person("dani@example.com");
    for (let i = 0; i < 5; i++) {
      at(NOW + i * 31_000);
      const asked = await send(
        "POST",
        "/auth/sign-up/codes",
        { email: FREE },
        { ip: `8.4.11.${i}` },
      );
      expect(asked.status).toBe(202);
    }
    at(NOW + 5 * 31_000);
    const sentBefore = email.sent.length;

    const response = await askEmailChange(dani, FREE);

    expect(response.status, await response.clone().text()).toBe(202);
    const sent = email.sent.slice(sentBefore);
    expect(sent.map((m) => m.to)).toEqual([FREE]);
    expect(sent[0]?.text).toMatch(/code to make this your login email is \d{6}\b/);
  });

  it("Given 5 email change codes went to one address in the last hour, when a 6th is asked, then the answer is 429 rate_limited and no email goes out", async () => {
    const { person, askEmailChange, email } = setup();
    const dani = await person("dani@example.com");
    for (let i = 0; i < 5; i++) {
      at(NOW + i * 31_000);
      expect((await askEmailChange(dani, FREE)).status).toBe(202);
    }
    at(NOW + 5 * 31_000);
    const sentBefore = email.sent.length;

    const response = await askEmailChange(dani, FREE);

    expect(response.status).toBe(429);
    expect((await errorOf(response)).code).toBe("rate_limited");
    expect(email.sent).toHaveLength(sentBefore);
  });

  it("Given 20 code requests of different purposes from one IP in the last hour, when that IP asks for one more of any purpose, then the answer is 429 rate_limited", async () => {
    const { person, send, askEmailChange, codes } = setup();
    const dani = await person("dani@example.com");
    // askEmailChange sends from this IP too.
    const ip = "1.2.3.4";
    const askSignUp = (address: string) =>
      send("POST", "/auth/sign-up/codes", { email: address }, { ip });
    const askReset = (name: string) => send("POST", "/auth/password-resets", { name }, { ip });
    const askDelete = () =>
      send("POST", "/v1/me/delete/codes", undefined, { ip, token: dani.token });
    // 31 seconds apart, and only 4 delete codes: just the IP cap can refuse one more of any purpose.
    const statuses = [(await askSignUp("extra@example.com")).status];
    for (let i = 0; i < 5; i++) {
      at(NOW + i * 31_000);
      statuses.push((await askSignUp(`new${i}@example.com`)).status);
      statuses.push((await askReset(`unknown${i}@example.com`)).status);
      statuses.push((await askEmailChange(dani, `change${i}@example.com`)).status);
      if (i < 4) statuses.push((await askDelete()).status);
    }
    at(NOW + 5 * 31_000);
    const stored = codes.codes.length;

    const oneMore = [
      await askSignUp("last-new@example.com"),
      await askReset("last-unknown@example.com"),
      await askEmailChange(dani, "last-change@example.com"),
      await askDelete(),
    ];

    expect(statuses).toEqual(Array(20).fill(202));
    expect(oneMore.map((r) => r.status)).toEqual([429, 429, 429, 429]);
    for (const refused of oneMore) expect((await errorOf(refused)).code).toBe("rate_limited");
    expect(codes.codes).toHaveLength(stored);
  });
});

// B274 acceptance: login lockout hardening (spec agent-os/specs/2026-12-19-0829-login-lockout-
// hardening, acceptance.md). The lock key is the account, `hmac("account", userId)`, for log in,
// the Me checks and reset; an unknown name keeps its typed-name key. Lines that need the real
// database (parallel tries, stored rows) are in password-logins.routes.db.test.ts and
// supabase/tests/password_login.sql.
describe("Login lockout hardening (B274)", () => {
  /** The account's lock key, as the limits HMAC makes it (kind "account", LIMITS_HMAC_SECRET). */
  const accountKey = (userId: string) =>
    createHmac("sha256", LIMITS_SECRET).update(`account:${userId}`).digest("hex");
  const nameKey = (name: string) =>
    createHmac("sha256", LIMITS_SECRET).update(`name:${name}`).digest("hex");
  const askReset = (send: ReturnType<typeof setup>["send"], name: string) =>
    send("POST", "/auth/password-resets", { name }, { ip: "7.4.0.1" });
  const confirmReset = (send: ReturnType<typeof setup>["send"], name: string, code: string) =>
    send(
      "POST",
      "/auth/password-resets/confirm",
      { name, code, password: NEW_PASSWORD },
      { ip: "7.4.0.1" },
    );
  /** 3 wrong passwords by email and 2 by username, each from its own IP: 5 for the account. */
  const lockAcrossNames = async (logIn: ReturnType<typeof setup>["logIn"], email: string) => {
    for (let i = 0; i < 3; i++) await logIn(email, WRONG, `20.7.4.${i + 1}`);
    for (let i = 0; i < 2; i++) await logIn("sam_keys", WRONG, `20.7.5.${i + 1}`);
  };

  // Lock per account

  it("Given a person with an email and a username, when 3 wrong passwords come by email and 2 by username within 15 minutes, then the 6th try by either name is refused with the neutral `login_failed`", async () => {
    const { person, setUsername, logIn } = setup();
    const sam = await person("sam@example.com");
    await setUsername(sam, "sam_keys");
    await lockAcrossNames(logIn, sam.email);

    at(NOW + 14 * MINUTE);
    const byEmail = await sameShape(await logIn(sam.email, PASSWORD, "20.7.6.1"));
    const byName = await sameShape(await logIn("sam_keys", PASSWORD, "20.7.6.2"));
    const unknown = await sameShape(await logIn("nobody@example.com", WRONG, "20.7.6.3"));

    expect(byEmail).toMatchObject({ status: 422, code: "login_failed" });
    expect(byName).toEqual(unknown);
    expect(byEmail).toEqual(unknown);
  });

  it("Given a person locked by 5 wrong passwords on their username, when the right password comes by email within 15 minutes, then it is refused with the neutral `login_failed`", async () => {
    const { person, setUsername, lock, logIn } = setup();
    const sam = await person("sam@example.com");
    await setUsername(sam, "sam_keys");
    await lock("sam_keys");

    at(NOW + 14 * MINUTE);
    const response = await sameShape(await logIn(sam.email, PASSWORD, "20.7.7.1"));
    const unknown = await sameShape(await logIn("nobody@example.com", WRONG, "20.7.7.2"));

    expect(response).toMatchObject({ status: 422, code: "login_failed" });
    expect(response).toEqual(unknown);
  });

  it("Given a person with 4 wrong passwords in the Me current-password check, when a wrong login by email comes, then the account is locked (one counter for log in and Me checks)", async () => {
    const { person, setUsername, changePassword, logIn } = setup();
    const sam = await person("sam@example.com");
    await setUsername(sam, "sam_keys");
    for (let i = 0; i < 4; i++) await changePassword(sam, WRONG, NEW_PASSWORD);

    const wrong = await logIn(sam.email, WRONG, "20.7.8.1");
    const byName = await logIn("sam_keys", PASSWORD, "20.7.8.2");
    const meCheck = await changePassword(sam, PASSWORD, NEW_PASSWORD);

    expect(wrong.status).toBe(422);
    expect(byName.status).toBe(422);
    expect((await errorOf(byName)).code).toBe("login_failed");
    expect(meCheck.status).toBe(422);
    expect((await errorOf(meCheck)).code).toBe("login_failed");
  });

  it("Given a failed login for a known name and for an unknown name, when the rows are counted, then each took exactly one row and the dummy compare ran for the unknown one", async () => {
    const { person, setUsername, logIn, attempts } = setup();
    const sam = await person("sam@example.com");
    await setUsername(sam, "sam_keys");
    attempts.attempts.length = 0;

    const rowsBefore = attempts.attempts.length;
    await logIn("sam_keys", WRONG, "20.7.9.1");
    const knownRows = attempts.attempts.slice(rowsBefore).map((row) => row.nameHmac);
    const verifiesBefore = verifyCalls();
    await logIn("nobody_here", WRONG, "20.7.9.2");
    const unknownVerifies = verifyCalls() - verifiesBefore;
    const unknownRows = attempts.attempts.slice(rowsBefore + 1).map((row) => row.nameHmac);

    expect(knownRows).toEqual([accountKey(sam.userId)]);
    expect(unknownRows).toEqual([nameKey("nobody_here")]);
    expect(unknownVerifies).toBe(1);
  });

  it("Given 5 wrong tries on an unknown name, when a 6th comes within 15 minutes, then it is refused with the same neutral message", async () => {
    const { person, setUsername, lock, logIn } = setup();
    const sam = await person("sam@example.com");
    await setUsername(sam, "sam_keys");
    await lock("ghost_name");
    await lock("sam_keys");

    at(NOW + 14 * MINUTE);
    const ghost = await sameShape(await logIn("ghost_name", PASSWORD, "20.7.10.1"));
    // The known account, locked on its username, tried by its email: the same answer.
    const known = await sameShape(await logIn(sam.email, PASSWORD, "20.7.10.2"));

    expect(ghost).toMatchObject({ status: 422, code: "login_failed" });
    expect(known).toEqual(ghost);
  });

  it("Given a locked account, when its owner resets the password by emailed code, then the new password logs in at once by email and by username", async () => {
    const { person, setUsername, logIn, send, lastCode, minter } = setup();
    const sam = await person("sam@example.com");
    await setUsername(sam, "sam_keys");
    await lockAcrossNames(logIn, sam.email);
    const lockedBefore = await logIn(sam.email, PASSWORD, "20.7.11.1");

    await askReset(send, sam.email);
    const reset = await confirmReset(send, sam.email, lastCode(sam.email));
    const byEmail = await logIn(sam.email, NEW_PASSWORD, "20.7.11.2");
    const byName = await logIn("sam_keys", NEW_PASSWORD, "20.7.11.3");

    expect(lockedBefore.status).toBe(422);
    expect(reset.status).toBe(200);
    expect(await loggedInAs(byEmail, minter.minted)).toEqual({ status: 200, user: sam.userId });
    expect(await loggedInAs(byName, minter.minted)).toEqual({ status: 200, user: sam.userId });
  });

  it("Given a locked account, when the owner's username is changed, then the lock still holds for the new username until 15 minutes after the 5th failure", async () => {
    const { person, setUsername, lock, logIn, logins } = setup();
    const sam = await person("sam@example.com");
    await setUsername(sam, "sam_old");
    await lock("sam_old");
    // Changed in the store: the Me route itself needs the current password, which is locked.
    const renamed = await logins.saveUsername(
      sam.userId,
      "sam_new",
      createHmac("sha256", RESERVED_SECRET).update("username:sam_new").digest("hex"),
      null,
    );

    at(NOW + 14 * MINUTE);
    const stillLocked = await logIn("sam_new", PASSWORD, "20.7.12.1");
    at(NOW + 15 * MINUTE);
    const afterWindow = await logIn("sam_new", PASSWORD, "20.7.12.2");

    expect(renamed).toBe("saved");
    expect(stillLocked.status).toBe(422);
    expect((await errorOf(stillLocked)).code).toBe("login_failed");
    expect(afterWindow.status).toBe(200);
  });

  // Limit names in the log

  it("Given the per-IP cap is full, when `PUT /v1/me/username` is called, then it answers 429 `rate_limited` and the log names the limit `login_per_ip`", async () => {
    const { person, logIn, setUsername, lines } = setup();
    const sam = await person("sam@example.com");
    for (let i = 0; i < 30; i++) await logIn(`nobody${i}@example.com`, WRONG, "1.2.3.4");

    const response = await setUsername(sam, "sam_keys");

    const limits = lines.map((line) => line.fields?.limit).filter(Boolean);
    expect(response.status).toBe(429);
    expect((await errorOf(response)).code).toBe("rate_limited");
    expect(limits.at(-1)).toBe("login_per_ip");
  });

  it("Given 20 username tries by one person in a minute, when a 21st comes, then it answers 429 `rate_limited` and the log names the limit `username_per_user`", async () => {
    const { person, setUsername, lines } = setup();
    const sam = await person("sam@example.com");
    for (let i = 0; i < 20; i++) await setUsername(sam, `sam_try_${i}`);

    const response = await setUsername(sam, "sam_try_21");

    const limits = lines.map((line) => line.fields?.limit).filter(Boolean);
    expect(response.status).toBe(429);
    expect((await errorOf(response)).code).toBe("rate_limited");
    expect(limits.at(-1)).toBe("username_per_user");
  });

  // Permissions

  it("Given person A locked, when person B logs in with the right password from another IP, then B is logged in (one account's lock never touches another)", async () => {
    const { person, setUsername, logIn, minter } = setup();
    const sam = await person("sam@example.com");
    const lee = await person("lee@example.com");
    await setUsername(sam, "sam_keys");
    await lockAcrossNames(logIn, sam.email);

    const samTry = await logIn(sam.email, PASSWORD, "20.7.13.1");
    const leeTry = await logIn(lee.email, PASSWORD, "20.7.13.2");

    expect(samTry.status).toBe(422);
    expect(await loggedInAs(leeTry, minter.minted)).toEqual({ status: 200, user: lee.userId });
  });
});

// Spec: agent-os/specs/2026-12-23-0042-login-person-name (API, Permissions). The store's new
// `nameOf(userId)` answers the person's own name; its real read is in the db test.
describe("Login answers the person's name (B483)", () => {
  it("Given a person with a name, when they ask `GET /v1/me/login`, then it answers their email, username and name", async () => {
    const { person, setUsername, myLogin } = setup();
    const avi = await person("avi@example.com", { name: "Avi Cohen" });
    await setUsername(avi, "avi_keys");

    const response = await myLogin(avi);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      email: avi.email,
      username: "avi_keys",
      name: "Avi Cohen",
      phone: null,
    });
  });

  it.each([
    ["null", null],
    ["empty", ""],
    ["blank", "   "],
  ])(
    "Given a person whose name is null or blank (%s), when they ask, then `name` is null and the rest is as before",
    async (_, name) => {
      const { person, myLogin, logins } = setup();
      const sam = await person("sam@example.com");
      const kept = logins.accounts.splice(0);
      if (name !== null) logins.accounts.push(...kept.map((one) => ({ ...one, name })));

      const response = await myLogin(sam);

      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({
        email: sam.email,
        username: null,
        name: null,
        phone: null,
      });
    },
  );

  it("Given the name read fails, when they ask, then the request fails and never answers a null name", async () => {
    const { person, myLogin, logins } = setup();
    const sam = await person("sam@example.com");
    Object.assign(logins, {
      nameOf: async () => {
        throw new Error("the name read failed");
      },
    });

    const response = await myLogin(sam);

    const body = (await response.json()) as Record<string, unknown>;
    expect(response.status).toBeGreaterThanOrEqual(500);
    expect(body).not.toHaveProperty("name");
    expect(body).not.toHaveProperty("email");
  });

  it("Given a person sets a username or confirms a new email, then the answer has no `name`, as before", async () => {
    const { person, setUsername, askEmailChange, confirmEmailChange, lastCode } = setup();
    const avi = await person("avi@example.com", { name: "Avi Cohen" });
    const to = "avi@new.example.com";

    const named = await setUsername(avi, "avi_keys");
    await askEmailChange(avi, to);
    const confirmed = await confirmEmailChange(avi, to, lastCode(to));

    expect(named.status).toBe(200);
    expect(await named.json()).toEqual({ email: avi.email, username: "avi_keys" });
    expect(confirmed.status).toBe(200);
    expect(await confirmed.json()).toEqual({ email: to, username: "avi_keys" });
  });

  it("Given no session, when it is asked, then 401", async () => {
    const { send } = setup();

    const response = await send("GET", "/v1/me/login", undefined);

    expect(response.status).toBe(401);
    expect(await response.json()).not.toHaveProperty("name");
  });
});

// Spec: agent-os/specs/2026-12-23-1231-email-change-same-answer. AppDeps `sleep` is the wait
// before an email change answers.
describe("Email change hides a failed send (B510)", () => {
  const ANSWER_WAIT_MS = 2000;
  const FAILED = "email_code_send_failed";
  const FREE = "new@example.com";
  const TAKEN = "lee@example.com";
  const SENT = { status: 202, body: { resendAfterSeconds: 30, expiresInSeconds: 600 } };

  type Send = EmailSender["send"];
  // The vendor text holds the address, as a real one may.
  const failsFast: Send = async () => {
    throw new Error(`mailbox ${FREE} refused`);
  };
  const neverAnswers: Send = () => new Promise<never>(() => undefined);

  /** A vendor that works until `use` gives it another way to send. `tried` is what it was asked. */
  function ownVendor() {
    let send: Send | null = null;
    const tried: EmailMessage[] = [];
    return {
      tried,
      use: (next: Send | null) => {
        send = next;
        tried.length = 0;
      },
      wrap: (fake: EmailSender): EmailSender => ({
        send(message) {
          tried.push(message);
          return send ? send(message) : fake.send(message);
        },
      }),
    };
  }

  /** The wait, owned by the test: it writes down each length and ends all waits on `end()`. */
  function ownWait() {
    const lengths: number[] = [];
    const open: (() => void)[] = [];
    return {
      lengths,
      sleep: (ms: number) =>
        new Promise<void>((done) => {
          lengths.push(ms);
          open.push(done);
        }),
      end: () => {
        for (const done of open.splice(0)) done();
      },
    };
  }

  /** The answer if there is one by now, else null: a stuck request fails a test, not its timeout. */
  const answerByNow = async (asking: Response | Promise<Response>) =>
    Promise.race([asking, letItRun().then(() => null)]);

  const bodyOf = async (response: Response | null) => ({
    status: response?.status,
    body: await response?.json(),
  });

  /** Sam asks, Lee has the taken address. The vendor works while both sign up. */
  async function twoPeople(sleep?: (ms: number) => Promise<void>) {
    const vendor = ownVendor();
    const app = setup({ vendor: vendor.wrap, ...(sleep ? { sleep } : {}) });
    const sam = await app.person("sam@example.com");
    await app.person(TAKEN);
    const linesBefore = app.lines.length;
    vendor.use(null);
    /** Lines and alerts of the failed send. */
    const failures = () => ({
      lines: app.lines.slice(linesBefore).filter((line) => line.message === FAILED),
      alerts: app.errorReporter.captured,
    });
    return { ...app, vendor, sam, failures };
  }

  /** Sends a request and waits until it sleeps, answers or hangs in the vendor (argon2 is slow). */
  async function start(
    ask: () => Response | Promise<Response>,
    reached: () => boolean,
  ): Promise<{ asking: Promise<Response> }> {
    let answered = false;
    const asking = Promise.resolve(ask()).then((response) => {
      answered = true;
      return response;
    });
    await vi.waitFor(() => expect(answered || reached()).toBe(true));
    await letItRun();
    return { asking };
  }

  it("Given the email vendor fails, when an email change is asked for a free and a taken address, then both get the same 202 with the same body", async () => {
    const { vendor, sam, askEmailChange } = await twoPeople();
    vendor.use(failsFast);

    const free = await bodyOf(await askEmailChange(sam, FREE));
    const taken = await bodyOf(await askEmailChange(sam, TAKEN));

    expect(vendor.tried.map((message) => message.to)).toEqual([FREE]);
    expect(free).toEqual(SENT);
    expect(taken).toEqual(SENT);
  });

  it("Given the email vendor fails on an email change, when the logs and alerts are read, then there is one `email_code_send_failed` error line and one alert, and neither holds the address or code", async () => {
    const { vendor, sam, askEmailChange, failures } = await twoPeople();
    vendor.use(failsFast);

    const response = await askEmailChange(sam, FREE);

    const { lines, alerts } = failures();
    const code = vendor.tried[0]?.text.match(CODE)?.[1] ?? "no code made";
    expect(response.status).toBe(202);
    expect(lines).toHaveLength(1);
    expect(lines[0]?.fields).toMatchObject({ reason: "failed", route: expect.any(String) });
    expect(alerts).toHaveLength(1);
    expect(alerts[0]?.context).toMatchObject({ alert: FAILED, reason: "failed" });
    // The request id is random and may hold any 6 digits by chance: read without it.
    const written = [...lines, ...alerts.flatMap((a) => [String(a.error), a.context])]
      .map((part) => JSON.stringify(part, (key, value) => (key === "requestId" ? "" : value)))
      .join(" ");
    for (const raw of [FREE, "mailbox", code]) expect(written).not.toContain(raw);
  });

  it("Given an email change code failed to send, when the same address is asked for again within 30 s, then the answer is 429 `resend_too_soon`, the same as for a taken address", async () => {
    const { vendor, sam, askEmailChange } = await twoPeople();
    vendor.use(failsFast);
    const first = [await askEmailChange(sam, FREE), await askEmailChange(sam, TAKEN)];

    at(NOW + 29_000);
    const freeAgain = await sameShape(await askEmailChange(sam, FREE));
    const takenAgain = await sameShape(await askEmailChange(sam, TAKEN));

    expect(first.map((response) => response.status)).toEqual([202, 202]);
    expect(freeAgain).toMatchObject({ status: 429, code: "resend_too_soon" });
    expect(takenAgain).toEqual(freeAgain);
  });

  it("Given an email change code failed to send, when a new one is asked for after 30 s and the vendor works, then the new code arrives and changes the email", async () => {
    const { vendor, sam, askEmailChange, confirmEmailChange, lastCode, myLogin } =
      await twoPeople();
    vendor.use(async () => {
      throw new EmailSendFailed("unavailable", 502);
    });
    const failed = await askEmailChange(sam, FREE);
    vendor.use(null);

    at(NOW + 31_000);
    const again = await askEmailChange(sam, FREE);
    const confirmed = await confirmEmailChange(sam, FREE, lastCode(FREE));

    expect(failed.status).toBe(202);
    expect(again.status).toBe(202);
    expect(confirmed.status).toBe(200);
    expect(await (await myLogin(sam)).json()).toMatchObject({ email: FREE });
  });

  it.each([
    { how: "answers fast", send: null, logged: 0 },
    { how: "fails fast", send: failsFast, logged: 1 },
    { how: "never answers", send: neverAnswers, logged: 1 },
  ])(
    "Given a vendor that answers fast, fails fast or never answers ($how), when an email change is asked for a free and a taken address, then both answer after the same fixed 2 s",
    async ({ send, logged }) => {
      const wait = ownWait();
      const { vendor, sam, askEmailChange, failures } = await twoPeople(wait.sleep);
      vendor.use(send);

      const free = await start(
        () => askEmailChange(sam, FREE),
        () => wait.lengths.length === 1 || vendor.tried.length === 1,
      );
      const sleptByFree = wait.lengths.length;
      const taken = await start(
        () => askEmailChange(sam, TAKEN),
        () => wait.lengths.length > sleptByFree,
      );
      const asking = [free.asking, taken.asking];
      const early = await Promise.all(asking.map(answerByNow));
      const triedEarly = vendor.tried.map((message) => message.to);
      const lengths = [...wait.lengths];
      wait.end();
      const answers = await Promise.all(asking.map(answerByNow));

      expect(lengths).toEqual([ANSWER_WAIT_MS, ANSWER_WAIT_MS]);
      expect(early).toEqual([null, null]);
      // The free address's email goes out inside the wait, not after it.
      expect(triedEarly).toEqual([FREE]);
      expect(answers.map((response) => response?.status)).toEqual([202, 202]);
      // Nobody waits a second time.
      expect(wait.lengths).toHaveLength(2);
      expect(failures().lines).toHaveLength(logged);
      expect(failures().alerts).toHaveLength(logged);
    },
  );

  it("Given an email change code still sending after 2 s, when the API answers, then it is the same 202 and the failure is logged and alerted once", async () => {
    const wait = ownWait();
    const { vendor, sam, askEmailChange, failures } = await twoPeople(wait.sleep);
    vendor.use(neverAnswers);

    const { asking } = await start(
      () => askEmailChange(sam, FREE),
      () => vendor.tried.length === 1,
    );
    wait.end();
    const answer = await answerByNow(asking);

    const { lines, alerts } = failures();
    expect(await bodyOf(answer)).toEqual(SENT);
    expect(lines).toHaveLength(1);
    expect(lines[0]?.fields).toMatchObject({ reason: "too_slow" });
    expect(alerts.map((alert) => alert.context?.alert)).toEqual([FAILED]);
    expect(alerts[0]?.context).toMatchObject({ reason: "too_slow" });
  });

  it("Given an email change code that fails after the API answered, when the error comes, then it is caught and nothing more is logged or alerted", async () => {
    let failNow: (error: Error) => void = () => undefined;
    const wait = ownWait();
    const app = await twoPeople(wait.sleep);
    app.vendor.use(
      () =>
        new Promise<never>((_done, fail) => {
          failNow = fail;
        }),
    );
    const uncaught: unknown[] = [];
    const onUncaught = (error: unknown) => uncaught.push(error);
    process.on("unhandledRejection", onUncaught);
    onTestFinished(() => {
      process.off("unhandledRejection", onUncaught);
    });
    const { asking } = await start(
      () => app.askEmailChange(app.sam, FREE),
      () => app.vendor.tried.length === 1,
    );
    wait.end();
    const answer = await answerByNow(asking);
    const before = { lines: app.lines.length, alerts: app.errorReporter.captured.length };

    failNow(new EmailSendFailed("unavailable", 502));
    await letItRun();

    expect(answer?.status).toBe(202);
    expect(uncaught).toEqual([]);
    expect(before.alerts).toBe(1);
    expect({ lines: app.lines.length, alerts: app.errorReporter.captured.length }).toEqual(before);
  });

  it("Given a wrong current password and a failing vendor, when an email change is asked for a free and a taken address, then both get the same 422 `login_failed`, nothing is sent and nobody waits the 2 s", async () => {
    const wait = ownWait();
    const { vendor, sam, askEmailChange } = await twoPeople(wait.sleep);
    vendor.use(failsFast);

    const free = await sameShape(await askEmailChange(sam, FREE, WRONG));
    const taken = await sameShape(await askEmailChange(sam, TAKEN, WRONG));

    expect(free).toMatchObject({ status: 422, code: "login_failed" });
    expect(taken).toEqual(free);
    expect(vendor.tried).toEqual([]);
    expect(wait.lengths).toEqual([]);
  });
});

describe("The safe reason of a failed change notice (B555)", () => {
  const OLD = "sam@example.com";
  const NEW = "new@example.com";
  const VENDOR_TEXT = `mailbox ${OLD} refused`;
  const fromPort = (reason: "rejected" | "not_allowed" | "unavailable") =>
    Object.assign(new EmailSendFailed(reason, 422), { message: VENDOR_TEXT });

  it.each([
    { from: "rejected", error: fromPort("rejected"), reason: "rejected" },
    { from: "not_allowed", error: fromPort("not_allowed"), reason: "not_allowed" },
    { from: "unavailable", error: fromPort("unavailable"), reason: "unavailable" },
    { from: "no port", error: new Error(VENDOR_TEXT), reason: "failed" },
  ])(
    "Given a change notice email that fails with $from, when the log and the report are read, then the line has reason `$reason` and neither holds an address, the code or the vendor's text",
    async ({ error, reason }) => {
      let failing = false;
      const app = setup({
        vendor: (fake) => ({
          async send(message) {
            if (failing) throw error;
            return fake.send(message);
          },
        }),
      });
      const sam = await app.person(OLD);
      await app.askEmailChange(sam, NEW);
      const code = app.lastCode(NEW);
      failing = true;

      const response = await app.confirmEmailChange(sam, NEW, code);

      expect(response.status).toBe(200);
      const failed = app.lines.filter((line) => line.message === "email_change_notice_failed");
      expect(failed).toHaveLength(1);
      expect(failed[0]?.fields).toMatchObject({ reason });
      const captured = app.errorReporter.captured.flatMap((a) => [String(a.error), a]);
      // The request id is random and may hold any 6 digits by chance: read without it.
      const written = [...app.lines, ...captured]
        .map((part) => JSON.stringify(part, (key, value) => (key === "requestId" ? "" : value)))
        .join(" ");
      for (const raw of [OLD, NEW, "mailbox", code]) expect(written).not.toContain(raw);
    },
  );
});

// B526. Spec: agent-os/specs/2026-12-24-0430-email-cap-fair
describe("The change notice and the day's email count (B526)", () => {
  const OLD = "sam@example.com";
  const NEW = "new@example.com";

  /** Sam asks for a change to NEW; answers what confirms it. */
  async function askedChange(rateLimits: RateLimits) {
    const app = setup({ rateLimits });
    const sam = await app.person(OLD);
    await app.askEmailChange(sam, NEW);
    const code = app.lastCode(NEW);
    const confirm = () => app.confirmEmailChange(sam, NEW, code);
    const notices = () => app.email.sent.filter((m) => m.to === OLD && !CODE.test(m.text));
    return { confirm, notices };
  }

  it("Given an email change, when the notice goes to the old address, then the day's total has one more and no owner's count changes", async () => {
    const store = createMemoryRateLimits();
    const counted: string[] = [];
    const { confirm, notices } = await askedChange({
      take: async (checks, query) => {
        const full = await store.take(checks, query);
        if (!full) counted.push(...checks.map((check) => check.name));
        return full;
      },
    });
    counted.length = 0;

    const response = await confirm();

    expect(response.status).toBe(200);
    expect(notices()).toHaveLength(1);
    expect(counted.filter((name) => name === "email_total")).toHaveLength(1);
    expect(counted).not.toContain("email_per_owner");
  });

  it("Given a count that fails, when an email is changed, then the notice still goes out and the change answers as today", async () => {
    const store = createMemoryRateLimits();
    let failed = 0;
    const { confirm, notices } = await askedChange({
      take: async (checks, query) => {
        if (!checks.some((check) => check.name === "email_total")) return store.take(checks, query);
        failed += 1;
        throw new Error("db down");
      },
    });

    const response = await confirm();

    expect(failed).toBeGreaterThan(0);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ email: NEW, username: null });
    expect(notices()).toHaveLength(1);
  });
});

describe("A login code when Resend's quota is used up (B526)", () => {
  /** A sign up code asked from a vendor that fails like this. */
  async function askedWith(error: EmailSendFailed) {
    const app = setup({
      vendor: () => ({
        send: async () => {
          throw error;
        },
      }),
    });
    const response = await app.send("POST", "/auth/sign-up/codes", { email: "free@example.com" });
    await letItRun();
    const reasons = app.lines
      .filter((line) => line.message === "email_code_send_failed")
      .map((line) => line.fields?.reason);
    const { requestId: _requestId, ...body } = (await response.json()) as Record<string, unknown>;
    const error_ = body.error as Record<string, unknown> | undefined;
    if (error_) delete error_.requestId;
    return { answer: { status: response.status, body }, reasons };
  }

  it("Given Resend's quota is used up, when a login code is asked for, then it answers as for a provider that is down, and the log line's reason is `quota`", async () => {
    const down = await askedWith(new EmailSendFailed("unavailable", 503));

    const quota = await askedWith(new EmailSendFailed("quota", 429));

    expect(quota.answer).toEqual(down.answer);
    expect(quota.reasons).toEqual(["quota"]);
  });

  // B722: a code with another body was not sent.
  it("Given the port says `already_sent` for a login code, then it counts as a failed send", async () => {
    const down = await askedWith(new EmailSendFailed("unavailable", 503));

    const already = await askedWith(new EmailSendFailed("already_sent" as never, 409));

    expect(already.answer).toEqual(down.answer);
    expect(already.reasons).toEqual(["already_sent"]);
  });
});

describe("A limit on email changes per person (B585)", () => {
  const OLD = "sam@example.com";
  const TAKEN = "dani@example.com";
  const DAY = 24 * HOUR;
  /** More than an hour apart, so the 30 s, address and IP limits never refuse. */
  const GAP = 70 * MINUTE;

  /** Sam asks for a change to each address in turn, the first one at NOW. */
  async function askedFor(addresses: string[]) {
    const app = setup();
    const sam = await app.person(OLD);
    const dani = await app.person(TAKEN);
    const statuses: number[] = [];
    for (const [i, address] of addresses.entries()) {
      at(NOW + i * GAP);
      statuses.push((await app.askEmailChange(sam, address)).status);
    }
    return { ...app, sam, dani, statuses };
  }
  const free = (count: number) => Array.from({ length: count }, (_, i) => `new${i}@example.com`);
  const allAsked = (count: number) => Array(count).fill(202);

  it("Given a person who asked for 5 email changes in 24 hours, each to another address and more than an hour apart, when they ask for a 6th, then the answer is 429 `rate_limited` with `Retry-After` until the 24 hours end, and no email goes out", async () => {
    const { sam, askEmailChange, email, statuses } = await askedFor(free(5));
    at(NOW + 5 * GAP);
    const sentBefore = email.sent.length;

    const sixth = await askEmailChange(sam, "sixth@example.com");

    expect(statuses).toEqual(allAsked(5));
    expect(sixth.status).toBe(429);
    expect((await errorOf(sixth)).code).toBe("rate_limited");
    expect(sixth.headers.get("retry-after")).toBe(String((DAY - 5 * GAP) / 1000));
    expect(email.sent).toHaveLength(sentBefore);
  });

  it("Given a person at that limit, when 24 hours have passed since the first one, then they can ask again and the code goes out", async () => {
    const { sam, askEmailChange, email } = await askedFor(free(5));
    at(NOW + DAY - 1000);
    const tooSoon = await askEmailChange(sam, "again@example.com");
    at(NOW + DAY);
    const sentBefore = email.sent.length;

    const response = await askEmailChange(sam, "again@example.com");

    expect(tooSoon.status).toBe(429);
    expect(response.status).toBe(202);
    const sent = email.sent.slice(sentBefore);
    expect(sent.map((m) => m.to)).toEqual(["again@example.com"]);
    expect(sent[0]?.text).toMatch(CODE);
  });

  it("Given a person at that limit, when they ask for a free and a taken address, then both get the same 429", async () => {
    const { sam, askEmailChange } = await askedFor(free(5));
    at(NOW + 5 * GAP);

    const toFree = await askEmailChange(sam, "sixth@example.com");
    const toTaken = await askEmailChange(sam, TAKEN);

    expect(toFree.status).toBe(429);
    expect(toTaken.headers.get("retry-after")).toBe(toFree.headers.get("retry-after"));
    expect(await sameShape(toTaken)).toEqual(await sameShape(toFree));
  });

  it("Given a person who asked for 4 changes to taken addresses and 1 to a free one, when they ask again, then it is refused: both kinds count", async () => {
    const { sam, askEmailChange, statuses } = await askedFor([
      ...Array<string>(4).fill(TAKEN),
      "new@example.com",
    ]);
    at(NOW + 5 * GAP);

    const response = await askEmailChange(sam, "sixth@example.com");

    expect(statuses).toEqual(allAsked(5));
    expect(response.status).toBe(429);
    expect((await errorOf(response)).code).toBe("rate_limited");
  });

  it("Given a person who asked for the 5th change, when they type its code, then the email changes and the notice goes to the old address", async () => {
    const { sam, askEmailChange, confirmEmailChange, lastCode, email } = await askedFor(free(5));
    const fifth = "new4@example.com";
    // At the limit now: a new change is refused, the code of the 5th still works.
    const sixth = await askEmailChange(sam, "sixth@example.com");

    const response = await confirmEmailChange(sam, fifth, lastCode(fifth));

    expect(sixth.status).toBe(429);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ email: fifth, username: null });
    expect(email.sent.filter((m) => m.to === OLD && !CODE.test(m.text))).toHaveLength(1);
  });

  it("Given a person at the limit, when another person of the same business asks for an email change, then they get 202", async () => {
    const { sam, dani, askEmailChange } = await askedFor(free(5));
    at(NOW + 5 * GAP);

    const refused = await askEmailChange(sam, "sixth@example.com");
    const other = await askEmailChange(dani, "dani-new@example.com");

    expect(refused.status).toBe(429);
    expect(other.status).toBe(202);
  });

  it("Given 5 email change requests with a wrong current password, when the 15 minute lockout is over and the person gives the right one, then all 5 of their changes are left", async () => {
    const { person, askEmailChange } = setup();
    const sam = await person(OLD);
    const wrong: number[] = [];
    for (const address of free(5)) wrong.push((await askEmailChange(sam, address, WRONG)).status);

    const right: number[] = [];
    for (const [i, address] of [...free(5), "sixth@example.com"].entries()) {
      at(NOW + 16 * MINUTE + i * GAP);
      right.push((await askEmailChange(sam, address)).status);
    }

    expect(wrong).toEqual(Array(5).fill(422));
    expect(right).toEqual([...allAsked(5), 429]);
  });
});

// B722. Spec: agent-os/specs/2026-12-26-1300-customer-reply-address
describe("Account emails have no reply address (B722)", () => {
  it('Given a login code and an "email changed" notice, when each is sent, then it has no `replyTo`', async () => {
    const app = setup();
    const sam = await app.person("sam@example.com");
    await app.askEmailChange(sam, "new@example.com");

    await app.confirmEmailChange(sam, "new@example.com", app.lastCode("new@example.com"));

    // The sign up code, the change code and the notice.
    expect(app.email.sent).toHaveLength(3);
    for (const message of app.email.sent) expect(message).not.toHaveProperty("replyTo");
  });
});
