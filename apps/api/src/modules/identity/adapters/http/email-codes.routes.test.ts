// B132 acceptance: emailed codes, sign up and forgot password, through the HTTP routes.
// Spec: agent-os/specs/2026-12-15-0510-login-without-sms (acceptance.md, shape.md "B132 build")
// B468 lines (a failed reset email): agent-os/specs/2026-12-23-0034-forgot-password-same-answer
// B555 lines (the safe reason): agent-os/specs/2026-12-23-2047-links-out-of-logs
// B411 lines on the public routes (limits per purpose): agent-os/specs/2026-12-22-2104-email-code-caps
//
// What these tests need from the build (written red first):
// - AppDeps `emailCodes` (an EmailCodeStore), `userLogins` (a UserLoginStore) and
//   `leakedPasswords` ({ isLeaked(password): Promise<boolean> }, the leaked-passwords port)
// - identity door: `createMemoryEmailCodeStore()` with `codes` and `verifyAttempts`,
//   `createMemoryUserLoginStore(accounts)` with `logins`, and `createPasswordHasher()` with
//   `verify(hash, password)`
// - `SessionMinter.ensureEmailUser()` on the fake session minter
import { createHmac } from "node:crypto";
import type { ApiError } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { createApp } from "../../../../app";
import { createFakeSessionMinter, type SessionMinter } from "../../../../integrations/auth-session";
import {
  createFakeEmailSender,
  type EmailMessage,
  type EmailSender,
  EmailSendFailed,
} from "../../../../integrations/email";
import { createFakeDb } from "../../../../platform/db";
import type { LogFields, Logger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";
import { createMemoryRateLimits } from "../../../../platform/rate-limit";
import { letItRun, noWait } from "../../../../platform/testing";
import { signUp as signUpUseCase } from "../../application/email-codes";
import type { LimitsHmac } from "../../application/ports";
import { LoginUnavailable } from "../../application/sms-codes";
import {
  createMemoryEmailCodeStore,
  createMemoryLoginAttemptStore,
  createMemoryUserLoginStore,
  createPasswordHasher,
} from "../../index";

const SECRET = "test-limits-hmac-secret-0123456789abcdef";
const NOW = Date.parse("2026-12-19T15:00:00Z");
const EMAIL = "sam@example.com";
const OTHER_EMAIL = "lee@example.com";
const IP = "1.2.3.4";
const OTHER_IP = "5.6.7.8";
const PASSWORD = "blue-van-keys-42";
const NEW_PASSWORD = "red-truck-locks-77";
const LEAKED = "password1234";
const NAME = "Sam Lee";
const USER_ID = "0193b6a0-7c00-7000-8000-000000013201";
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const CODE = /\b(\d{6})\b/;

/** One more address per number. */
const emailNo = (n: number) => `person${n}@example.com`;

function captureLogger() {
  const lines: { level: string; message: string; fields: LogFields | undefined }[] = [];
  const make = (bound: LogFields): Logger => {
    const at =
      (level: string) =>
      (message: string, fields?: LogFields): void => {
        lines.push({ level, message, fields: { ...bound, ...fields } });
      };
    return {
      debug: at("debug"),
      info: at("info"),
      warn: at("warn"),
      error: at("error"),
      fatal: at("fatal"),
      child: (fields) => make({ ...bound, ...fields }),
    };
  };
  return { logger: make({}), lines };
}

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

function setup(
  options: {
    accounts?: { userId: string; email: string; removed?: boolean }[];
    email?: EmailSender;
    minter?: SessionMinter;
    /** Not set: a reset answers with no real wait (B468). */
    sleep?: (ms: number) => Promise<void>;
  } = {},
) {
  const { logger, lines } = captureLogger();
  const errorReporter = createFakeErrorReporter();
  const email = createFakeEmailSender();
  const minter = createFakeSessionMinter({ users: [] });
  const codes = createMemoryEmailCodeStore();
  const logins = createMemoryUserLoginStore(options.accounts ?? []);
  const leaked = fakeLeakedPasswords();
  const app = createApp({
    logger,
    errorReporter,
    verifyToken: async () => {
      throw new Error("no sign-in on /auth routes");
    },
    db: createFakeDb(() => []),
    email: options.email ?? email,
    sessionMinter: options.minter ?? minter,
    emailCodes: codes,
    userLogins: logins,
    leakedPasswords: leaked,
    trustedProxyCount: 1,
    limitsHmacSecret: SECRET,
    sleep: options.sleep ?? noWait,
  });
  const post = (path: string, body: unknown, ip: string = IP) =>
    app.request(path, {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": ip },
      body: JSON.stringify(body),
    });
  const askSignUpCode = (to = EMAIL, ip = IP) => post("/auth/sign-up/codes", { email: to }, ip);
  const signUp = (
    code: string,
    more: { email?: string; password?: string; name?: string; phone?: string } = {},
    ip = IP,
  ) => post("/auth/sign-up", { email: EMAIL, password: PASSWORD, name: NAME, ...more, code }, ip);
  const askReset = (name = EMAIL, ip = IP) => post("/auth/password-resets", { name }, ip);
  const confirmReset = (
    code: string,
    more: { name?: string; password?: string; deviceId?: string } = {},
    ip = IP,
  ) =>
    post(
      "/auth/password-resets/confirm",
      { name: EMAIL, password: NEW_PASSWORD, ...more, code },
      ip,
    );
  /** The code in the newest email to this address. */
  const lastCode = (to = EMAIL) => {
    const message = email.sent.filter((m) => m.to === to).at(-1);
    return message?.text.match(CODE)?.[1] ?? "no code sent";
  };
  /** Code rows written straight into the store, as if sent earlier by other callers. */
  const seed = (count: number, at: number) => {
    for (let i = 0; i < count; i++) {
      const n = codes.codes.length;
      codes.codes.push({
        id: `seed-${n}`,
        purpose: "sign_up",
        addressHmac: `seed-address-${n}`,
        ipHmac: `seed-ip-${n}`,
        codeHmac: `seed-code-${n}`,
        wrongTries: 0,
        createdAt: new Date(at),
        expiresAt: new Date(at + 10 * MINUTE),
        usedAt: null,
        replacedAt: null,
      });
    }
  };
  return {
    post,
    askSignUpCode,
    signUp,
    askReset,
    confirmReset,
    lastCode,
    seed,
    email,
    minter,
    codes,
    logins,
    leaked,
    lines,
    errorReporter,
  };
}

const errorOf = async (response: Response) => ((await response.json()) as ApiError).error;
/** An error answer without its own requestId, to compare two answers. */
const sameShape = async (response: Response) => {
  const { requestId: _requestId, ...rest } = await errorOf(response);
  return { status: response.status, ...rest };
};
const wrong = (code: string) => (code === "000000" ? "111111" : "000000");
const at = (ms: number) => vi.setSystemTime(ms);
const newestRow = (codes: ReturnType<typeof createMemoryEmailCodeStore>) => codes.codes.at(-1);
const sessionKeys = async (response: Response) =>
  Object.keys(((await response.json()) as { session?: object }).session ?? {}).sort();

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  at(NOW);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("Emailed codes (B132)", () => {
  it("Given a code, when its row and the logs are read, then they hold no raw email address, IP or code", async () => {
    const { askSignUpCode, signUp, lastCode, codes, lines } = setup();
    await askSignUpCode();
    const code = lastCode();
    await signUp(wrong(code));

    const written = JSON.stringify([codes.codes, codes.verifyAttempts, lines]);

    expect(codes.codes).toHaveLength(1);
    expect(newestRow(codes)?.addressHmac).toMatch(/^[0-9a-f]{64}$/);
    expect(newestRow(codes)?.ipHmac).toMatch(/^[0-9a-f]{64}$/);
    for (const raw of [EMAIL, "sam@", IP, code]) expect(written).not.toContain(raw);
  });

  it("Given a code email, when the email port gets it, then the subject holds no code and the body says it expires in 10 minutes", async () => {
    const { askSignUpCode, email } = setup();

    const response = await askSignUpCode();

    const message = email.sent[0];
    expect(response.status).toBe(202);
    expect(email.sent).toHaveLength(1);
    expect(message?.text).toMatch(CODE);
    expect(message?.subject).not.toMatch(/\d{6}/);
    expect(message?.text).toMatch(/expires in 10 minutes/i);
  });

  // Spec: agent-os/specs/2026-12-27-2359-joining-and-customer-mail
  it("Given a code email, then its html shows the code once, alone in its element, and how long it works", async () => {
    const { askSignUpCode, email } = setup();

    await askSignUpCode();

    const { text = "", html = "" } = email.sent[0] ?? {};
    const [code = "no code"] = /\d{6}/.exec(text) ?? [];
    expect(html.split(`>${code}<`)).toHaveLength(2);
    expect(html).toContain("expires in 10 minutes");
  });

  it("Given a code older than 10 minutes, when it is typed, then the answer is `code_invalid` (choice 2)", async () => {
    const { askSignUpCode, signUp, lastCode } = setup();
    await askSignUpCode();

    at(NOW + 10 * MINUTE + 1_000);
    const response = await signUp(lastCode());

    expect(response.status).toBe(422);
    expect((await errorOf(response)).code).toBe("code_invalid");
  });

  it("Given 5 wrong tries on a code, when the right code is typed, then the answer is `code_invalid` and a new code is needed (choice 2)", async () => {
    const { askSignUpCode, signUp, lastCode } = setup();
    await askSignUpCode();
    const code = lastCode();
    for (let i = 0; i < 5; i++) await signUp(wrong(code));

    const right = await signUp(code);
    at(NOW + 31_000);
    await askSignUpCode();
    const withNewCode = await signUp(lastCode());

    expect(right.status).toBe(422);
    expect((await errorOf(right)).code).toBe("code_invalid");
    expect(withNewCode.status).toBe(201);
  });

  it("Given a wrong, expired, used, replaced or never-sent code, when the API answers, then it is the same `code_invalid` status, body and message (choice 3)", async () => {
    const { askSignUpCode, signUp, lastCode } = setup();
    // Wrong
    await askSignUpCode(emailNo(1));
    const wrongAnswer = await signUp(wrong(lastCode(emailNo(1))), { email: emailNo(1) });
    // Used
    await askSignUpCode(emailNo(2));
    await signUp(lastCode(emailNo(2)), { email: emailNo(2) });
    const usedAnswer = await signUp(lastCode(emailNo(2)), { email: emailNo(2) });
    // Replaced
    await askSignUpCode(emailNo(3));
    const replaced = lastCode(emailNo(3));
    await askSignUpCode(emailNo(4));
    at(NOW + 31_000);
    await askSignUpCode(emailNo(3));
    const replacedAnswer = await signUp(replaced, { email: emailNo(3) });
    // Never sent
    const neverSentAnswer = await signUp("123456", { email: emailNo(5) });
    // Expired
    at(NOW + 11 * MINUTE);
    const expiredAnswer = await signUp(lastCode(emailNo(4)), { email: emailNo(4) });

    const shapes = [
      await sameShape(wrongAnswer),
      await sameShape(usedAnswer),
      await sameShape(replacedAnswer),
      await sameShape(neverSentAnswer),
      await sameShape(expiredAnswer),
    ];

    expect(shapes[0]).toMatchObject({ status: 422, code: "code_invalid" });
    for (const shape of shapes) expect(shape).toEqual(shapes[0]);
  });

  it("Given a code sent less than 30 s ago to an address, when a new one is asked for, then the answer is 429 `resend_too_soon` (choice 2)", async () => {
    const { askSignUpCode, email } = setup();
    await askSignUpCode();

    at(NOW + 29_000);
    const tooSoon = await askSignUpCode(EMAIL, OTHER_IP);
    at(NOW + 30_000);
    const onTime = await askSignUpCode(EMAIL, OTHER_IP);

    expect(tooSoon.status).toBe(429);
    expect((await errorOf(tooSoon)).code).toBe("resend_too_soon");
    expect(onTime.status).toBe(202);
    expect(email.sent).toHaveLength(2);
  });

  it("Given 5 codes sent to one address in the last hour, when a 6th is asked for, then the answer is 429 `rate_limited` (choice 2)", async () => {
    const { askSignUpCode, email } = setup();
    for (let i = 0; i < 5; i++) {
      at(NOW + i * 31_000);
      expect((await askSignUpCode(EMAIL, `9.9.9.${i}`)).status).toBe(202);
    }

    at(NOW + 5 * 31_000);
    const sixth = await askSignUpCode(EMAIL, "9.9.9.50");
    at(NOW + HOUR + 1_000);
    const later = await askSignUpCode(EMAIL, "9.9.9.51");

    expect(sixth.status).toBe(429);
    expect((await errorOf(sixth)).code).toBe("rate_limited");
    expect(later.status).toBe(202);
    expect(email.sent).toHaveLength(6);
  });

  it("Given 20 code requests from one IP in the last hour, when another comes, then the answer is 429 `rate_limited` (choice 2)", async () => {
    const { askSignUpCode, email } = setup();
    for (let i = 0; i < 20; i++) expect((await askSignUpCode(emailNo(i), IP)).status).toBe(202);

    const fromSame = await askSignUpCode(emailNo(20), IP);
    const fromOther = await askSignUpCode(emailNo(20), OTHER_IP);

    expect(fromSame.status).toBe(429);
    expect((await errorOf(fromSame)).code).toBe("rate_limited");
    expect(fromOther.status).toBe(202);
    expect(email.sent).toHaveLength(21);
  });

  it("Given 50 code emails sent today (UTC) for all addresses, when another is asked for, then the answer is 429 `rate_limited` (choice 2)", async () => {
    const { askSignUpCode, seed, email } = setup();
    seed(50, Date.parse("2026-12-19T00:00:05Z"));

    const today = await askSignUpCode();
    at(Date.parse("2026-12-20T00:00:01Z"));
    const tomorrow = await askSignUpCode();

    expect(today.status).toBe(429);
    expect((await errorOf(today)).code).toBe("rate_limited");
    expect(tomorrow.status).toBe(202);
    expect(email.sent).toHaveLength(1);
  });

  it("Given the daily cap is reached, when more requests are refused that day, then the alert is reported once, not on every refused request", async () => {
    const { askSignUpCode, seed, errorReporter, lines } = setup();
    seed(49, Date.parse("2026-12-19T01:00:00Z"));

    const fiftieth = await askSignUpCode(emailNo(1), "9.9.9.1");
    const refused = [
      await askSignUpCode(emailNo(2), "9.9.9.2"),
      await askSignUpCode(emailNo(3), "9.9.9.3"),
      await askSignUpCode(emailNo(4), "9.9.9.4"),
    ];

    expect(fiftieth.status).toBe(202);
    expect(refused.map((r) => r.status)).toEqual([429, 429, 429]);
    expect(errorReporter.captured).toHaveLength(1);
    expect(lines.filter((line) => line.level === "error")).toHaveLength(1);
  });

  it("Given 20 verify calls from one IP in 15 minutes, when another comes, then the answer is 429 `rate_limited`", async () => {
    const { askSignUpCode, signUp, lastCode, codes } = setup();
    await askSignUpCode(EMAIL, OTHER_IP);
    for (let i = 0; i < 20; i++) {
      at(NOW + i * 30_000);
      expect((await signUp("123456", { email: emailNo(i) }, IP)).status).toBe(422);
    }

    at(NOW + 14 * MINUTE);
    const response = await signUp(lastCode(), {}, IP);

    expect(response.status).toBe(429);
    expect((await errorOf(response)).code).toBe("rate_limited");
    expect(newestRow(codes)?.usedAt).toBeNull();
  });

  it("Given a refused code request, when the counts are read, then nothing was stored or sent and no count was reset", async () => {
    const { askSignUpCode, codes, email } = setup();
    await askSignUpCode();
    const before = structuredClone(codes.codes);

    at(NOW + 10_000);
    const refused = await askSignUpCode();
    const after = structuredClone(codes.codes);
    at(NOW + 30_000);
    const atThirtySecondsFromFirst = await askSignUpCode();

    expect(refused.status).toBe(429);
    expect(after).toEqual(before);
    expect(email.sent).toHaveLength(2);
    // The refused ask did not restart the 30 s clock: it still runs from the first send.
    expect(atThirtySecondsFromFirst.status).toBe(202);
  });

  it("Given two code requests for one address at once, when the caps allow one more, then only one passes", async () => {
    const { askSignUpCode, email } = setup();
    for (let i = 0; i < 4; i++) {
      at(NOW + i * 31_000);
      expect((await askSignUpCode(EMAIL, `9.9.9.${i}`)).status).toBe(202);
    }

    at(NOW + 4 * 31_000);
    const statuses = (
      await Promise.all([askSignUpCode(EMAIL, "9.9.8.1"), askSignUpCode(EMAIL, "9.9.8.2")])
    ).map((r) => r.status);

    expect(statuses.sort()).toEqual([202, 429]);
    expect(email.sent).toHaveLength(5);
  });

  it("Given a new code for an address and purpose, when the earlier unused code is typed, then the answer is `code_invalid`", async () => {
    const { askSignUpCode, signUp, lastCode } = setup();
    await askSignUpCode();
    const first = lastCode();
    at(NOW + 31_000);
    await askSignUpCode();

    const response = await signUp(first);

    expect(lastCode()).not.toBe(first);
    expect(response.status).toBe(422);
    expect((await errorOf(response)).code).toBe("code_invalid");
  });

  it('Given a code sent for "Sam@Example.com ", when it is typed for "sam@example.com", then it is accepted', async () => {
    const { askSignUpCode, signUp, lastCode } = setup();
    await askSignUpCode("Sam@Example.com ");

    const response = await signUp(lastCode("sam@example.com"), { email: "sam@example.com" });

    expect(response.status).toBe(201);
  });

  it("Given a `sign_up` code, when it is used to reset a password, then the answer is `code_invalid`", async () => {
    const { askReset, confirmReset, lastCode, codes } = setup({
      accounts: [{ userId: USER_ID, email: EMAIL }],
    });
    await askReset();
    const row = newestRow(codes);
    if (row) row.purpose = "sign_up";

    const response = await confirmReset(lastCode());

    expect(response.status).toBe(422);
    expect((await errorOf(response)).code).toBe("code_invalid");
  });

  it("Given a `password_reset` code, when it is used to sign up, then the answer is `code_invalid`", async () => {
    const { askSignUpCode, signUp, lastCode, codes, minter } = setup();
    await askSignUpCode();
    const row = newestRow(codes);
    if (row) row.purpose = "password_reset";

    const response = await signUp(lastCode());

    expect(response.status).toBe(422);
    expect((await errorOf(response)).code).toBe("code_invalid");
    expect(minter.users).toEqual([]);
  });

  it("Given an `email_change` code, when it is used to sign up or reset a password, then the answer is `code_invalid`", async () => {
    const { askSignUpCode, signUp, askReset, confirmReset, lastCode, codes } = setup({
      accounts: [{ userId: USER_ID, email: OTHER_EMAIL }],
    });
    await askSignUpCode(EMAIL);
    const signUpRow = newestRow(codes);
    if (signUpRow) signUpRow.purpose = "email_change";
    await askReset(OTHER_EMAIL);
    const resetRow = newestRow(codes);
    if (resetRow) resetRow.purpose = "email_change";

    const signUpAnswer = await signUp(lastCode(EMAIL));
    const resetAnswer = await confirmReset(lastCode(OTHER_EMAIL), { name: OTHER_EMAIL });

    expect(signUpAnswer.status).toBe(422);
    expect((await errorOf(signUpAnswer)).code).toBe("code_invalid");
    expect(resetAnswer.status).toBe(422);
    expect((await errorOf(resetAnswer)).code).toBe("code_invalid");
  });

  it("Given a code sent to address A, when it is typed with address B, then the answer is `code_invalid`", async () => {
    const { askSignUpCode, signUp, lastCode, minter } = setup();
    await askSignUpCode(EMAIL);

    const response = await signUp(lastCode(EMAIL), { email: OTHER_EMAIL });

    expect(response.status).toBe(422);
    expect((await errorOf(response)).code).toBe("code_invalid");
    expect(minter.users).toEqual([]);
  });

  it("Given the email port fails after the code is stored, when the API answers, then it is 503 `email_unavailable` and the log line holds no address or code", async () => {
    const tried: EmailMessage[] = [];
    const failing: EmailSender = {
      async send(message) {
        tried.push(message);
        throw new EmailSendFailed("unavailable", 502);
      },
    };
    const { askSignUpCode, codes, lines, errorReporter } = setup({ email: failing });

    const response = await askSignUpCode();

    const code = tried[0]?.text.match(CODE)?.[1] ?? "no code made";
    const written = `${JSON.stringify(lines)} ${JSON.stringify(errorReporter.captured)}`;
    expect(response.status).toBe(503);
    expect((await errorOf(response)).code).toBe("email_unavailable");
    expect(codes.codes).toHaveLength(1);
    expect(lines.some((line) => line.level === "error")).toBe(true);
    for (const raw of [EMAIL, "sam@", code]) expect(written).not.toContain(raw);
  });

  it("Given code rows older than 2 days, when a code is sent, then they are deleted", async () => {
    const { askSignUpCode, seed, codes } = setup();
    seed(3, NOW - 2 * DAY - 1_000);
    seed(2, NOW - DAY);
    codes.verifyAttempts.push(
      { ipHmac: "old", at: new Date(NOW - 2 * DAY - 1_000) },
      { ipHmac: "recent", at: new Date(NOW - DAY) },
    );

    await askSignUpCode();

    expect(codes.codes.filter((row) => row.createdAt.getTime() < NOW - 2 * DAY)).toEqual([]);
    expect(codes.codes).toHaveLength(3);
    expect(codes.verifyAttempts.map((row) => row.ipHmac)).toEqual(["recent"]);
  });
});

describe("Sign up (B132)", () => {
  it("Given a free email, when a sign up code is asked for, then a `sign_up` code is emailed and the answer is 202", async () => {
    const { askSignUpCode, email, codes } = setup();

    const response = await askSignUpCode();

    expect(response.status).toBe(202);
    expect(await response.json()).toEqual({ resendAfterSeconds: 30, expiresInSeconds: 600 });
    expect(email.sent.map((m) => m.to)).toEqual([EMAIL]);
    expect(email.sent[0]?.text).toMatch(CODE);
    expect(newestRow(codes)?.purpose).toBe("sign_up");
  });

  it('Given an email that already logs in, when a sign up code is asked for, then no code is sent, a "you already have an account" email goes to it, and the answer is the same 202 with the same body (choice 3)', async () => {
    const { askSignUpCode, email } = setup({ accounts: [{ userId: USER_ID, email: EMAIL }] });

    const known = await askSignUpCode(EMAIL);
    const free = await askSignUpCode(OTHER_EMAIL);

    const toKnown = email.sent.filter((m) => m.to === EMAIL);
    expect(known.status).toBe(202);
    expect(free.status).toBe(202);
    expect(await known.json()).toEqual(await free.json());
    expect(toKnown).toHaveLength(1);
    expect(toKnown[0]?.text).not.toMatch(CODE);
    expect(`${toKnown[0]?.subject} ${toKnown[0]?.text}`).toMatch(/already have an account/i);
  });

  it('Given a removed person\'s email, when a sign up code is asked for, then no code is sent, the "you already have an account" email goes to it, and the answer is the same 202 (choice 3, B132 review)', async () => {
    const removed = { userId: USER_ID, email: EMAIL, removed: true };
    const { askSignUpCode, email } = setup({ accounts: [removed] });

    const response = await askSignUpCode(EMAIL);

    const sent = email.sent.filter((m) => m.to === EMAIL);
    expect(response.status).toBe(202);
    expect(await response.json()).toEqual({ resendAfterSeconds: 30, expiresInSeconds: 600 });
    expect(sent).toHaveLength(1);
    expect(sent[0]?.text).not.toMatch(CODE);
    expect(`${sent[0]?.subject} ${sent[0]?.text}`).toMatch(/already have an account/i);
  });

  it("Given an email another person added but has not verified, when a sign up code is asked for, then a `sign_up` code is sent", async () => {
    const { askSignUpCode, email, codes } = setup({
      accounts: [{ userId: USER_ID, email: OTHER_EMAIL }],
    });
    // The other person asked to change their login email to EMAIL and never typed the code.
    await askSignUpCode(EMAIL);
    const pending = newestRow(codes);
    if (pending) pending.purpose = "email_change";

    at(NOW + 31_000);
    const response = await askSignUpCode(EMAIL);

    expect(response.status).toBe(202);
    expect(email.sent.filter((m) => m.to === EMAIL)).toHaveLength(2);
    expect(email.sent.at(-1)?.text).toMatch(CODE);
    expect(newestRow(codes)?.purpose).toBe("sign_up");
  });

  it("Given the right code, a valid password and a name, when sign up is sent, then the person, their proven login email and a session are made and the answer is 201", async () => {
    const { askSignUpCode, signUp, lastCode, logins, minter } = setup();
    await askSignUpCode();

    const response = await signUp(lastCode());

    expect(response.status).toBe(201);
    expect(await sessionKeys(response)).toEqual(["accessToken", "expiresAt", "refreshToken"]);
    expect(minter.users).toHaveLength(1);
    expect(minter.minted).toEqual([minter.users[0]?.id]);
    expect(logins.logins).toEqual([
      expect.objectContaining({ userId: minter.users[0]?.id, email: EMAIL }),
    ]);
  });

  describe("Password before the code (2026-12-23-0030-password-before-code)", () => {
    const CODES = "/auth/sign-up/codes";

    it("Given a password under 10 characters, over 128 characters or on the leaked list, when a sign up code is asked, then the answer is 422 `password_rejected` with its reason, no email goes out and nothing counts against the code limits", async () => {
      const { post, email, codes } = setup();
      const cases = [
        ["short-pw1", "too_short"],
        ["x".repeat(129), "too_long"],
        [LEAKED, "leaked"],
      ] as const;

      for (const [password, reason] of cases) {
        const response = await post(CODES, { email: EMAIL, password });

        expect(response.status).toBe(422);
        expect(await errorOf(response)).toMatchObject({
          code: "password_rejected",
          details: [{ path: "password", message: reason }],
        });
      }
      expect(email.sent).toEqual([]);
      expect(codes.codes).toEqual([]);
    });

    it("Given a good password, when a sign up code is asked, then the code goes out, and the password is in no email, code row or log", async () => {
      const { post, signUp, lastCode, email, codes, lines } = setup();

      const response = await post(CODES, { email: EMAIL, password: PASSWORD });

      expect(response.status).toBe(202);
      expect(email.sent).toHaveLength(1);
      expect(JSON.stringify([email.sent, codes.codes, lines])).not.toContain(PASSWORD);
      expect((await signUp(lastCode())).status).toBe(201);
    });

    it("Given a leaked password, when a code is asked for a new and a known address, then both answers are the same", async () => {
      const { post } = setup({ accounts: [{ userId: USER_ID, email: OTHER_EMAIL }] });

      const fresh = await sameShape(await post(CODES, { email: EMAIL, password: LEAKED }));
      const known = await sameShape(await post(CODES, { email: OTHER_EMAIL, password: LEAKED }));

      expect(fresh).toMatchObject({ status: 422, code: "password_rejected" });
      expect(known).toEqual(fresh);
    });

    it("Given no password (an older app), when a sign up code is asked, then the code goes out as before", async () => {
      const { post, email } = setup();

      expect((await post(CODES, { email: EMAIL })).status).toBe(202);
      expect(email.sent).toHaveLength(1);
    });

    it("Given the leaked-password lookup fails, when a sign up code is asked, then the answer is 503 `auth_unavailable` and no email goes out", async () => {
      const { post, leaked, email, codes, lines } = setup();
      leaked.state.down = true;

      const response = await post(CODES, { email: EMAIL, password: PASSWORD });

      expect(response.status).toBe(503);
      expect((await errorOf(response)).code).toBe("auth_unavailable");
      expect(email.sent).toEqual([]);
      expect(codes.codes).toEqual([]);
      expect(JSON.stringify(lines)).not.toContain(PASSWORD);
    });

    it("Given 20 leaked checks from one IP in 15 minutes, when another code is asked with a password, then the answer is 429 `rate_limited` with no lookup, and a code already sent can still make the account", async () => {
      const { post, signUp, lastCode, leaked } = setup();
      await post(CODES, { email: EMAIL, password: PASSWORD });
      for (let i = 0; i < 19; i++) await post(CODES, { email: EMAIL, password: LEAKED });
      const lookups = vi.spyOn(leaked, "isLeaked");

      const refused = await post(CODES, { email: EMAIL, password: LEAKED });
      const elsewhere = await post(CODES, { email: EMAIL, password: LEAKED }, OTHER_IP);

      expect(refused.status).toBe(429);
      expect((await errorOf(refused)).code).toBe("rate_limited");
      expect(elsewhere.status).toBe(422);
      expect(lookups).toHaveBeenCalledTimes(1);
      expect((await signUp(lastCode())).status).toBe(201);
    });
  });

  it("Given a password under 10 characters, over 128 characters or on the leaked list, when sign up is sent, then the answer is 422 `password_rejected` and no code try is spent", async () => {
    const { askSignUpCode, signUp, lastCode, codes } = setup();
    await askSignUpCode();
    const code = lastCode();

    const answers = [];
    for (const password of ["short-pw1", "x".repeat(129), LEAKED]) {
      const response = await signUp(wrong(code), { password });
      answers.push(`${response.status} ${(await errorOf(response)).code}`);
    }

    expect(answers).toEqual(Array(3).fill("422 password_rejected"));
    expect(newestRow(codes)?.wrongTries).toBe(0);
    expect(newestRow(codes)?.usedAt).toBeNull();
  });

  it("Given the leaked-password lookup fails, when sign up is sent, then it is refused with a try-again message and no code try is spent", async () => {
    const { askSignUpCode, signUp, lastCode, codes, leaked } = setup();
    await askSignUpCode();
    leaked.state.down = true;

    const refused = await signUp(lastCode());
    const row = { ...newestRow(codes) };
    leaked.state.down = false;
    const retry = await signUp(lastCode());

    const error = await errorOf(refused);
    expect(refused.status).toBe(503);
    expect(error.code).toBe("auth_unavailable");
    expect(error.message).toMatch(/try again/i);
    expect(row.wrongTries).toBe(0);
    expect(row.usedAt).toBeNull();
    expect(retry.status).toBe(201);
  });

  it("Given a wrong code, when sign up is sent, then the answer is `code_invalid` and no user is made", async () => {
    const { askSignUpCode, signUp, lastCode, minter, logins } = setup();
    await askSignUpCode();

    const response = await signUp(wrong(lastCode()));

    expect(response.status).toBe(422);
    expect((await errorOf(response)).code).toBe("code_invalid");
    expect(minter.users).toEqual([]);
    expect(logins.logins).toEqual([]);
  });

  it("Given an email that got an account after its code was sent, when sign up is sent with that code, then the answer is `code_invalid` and nothing is made", async () => {
    const { askSignUpCode, signUp, lastCode, minter, logins } = setup();
    await askSignUpCode();
    const code = lastCode();
    // Someone else proved this address in the meantime.
    logins.logins.push({ userId: USER_ID, email: EMAIL, passwordHash: null });

    const response = await signUp(code);

    expect(response.status).toBe(422);
    expect((await errorOf(response)).code).toBe("code_invalid");
    expect(minter.users).toEqual([]);
    expect(minter.minted).toEqual([]);
    expect(logins.logins).toHaveLength(1);
  });

  it("Given the session minter fails, when sign up is sent with the right code, then the answer is 503 `auth_unavailable` and the code is not spent", async () => {
    const minter = createFakeSessionMinter({ users: [] });
    const { askSignUpCode, signUp, lastCode, codes } = setup({ minter });
    await askSignUpCode();
    minter.failMint("before_issue");

    const failed = await signUp(lastCode());
    const row = { ...newestRow(codes) };
    minter.failMint(null);
    const retry = await signUp(lastCode());

    expect(failed.status).toBe(503);
    expect((await errorOf(failed)).code).toBe("auth_unavailable");
    expect(row.usedAt).toBeNull();
    expect(row.wrongTries).toBe(0);
    expect(retry.status).toBe(201);
  });
});

describe("Sign up leaves no orphan Supabase user (B132 review)", () => {
  it("Given the account is saved by someone else after the code check, when sign up saves, then the answer is `code_invalid`, the new Supabase user is deleted with its session and a warn line holds its id", async () => {
    const { askSignUpCode, signUp, lastCode, minter, logins, lines } = setup();
    await askSignUpCode();
    logins.createAccount = async () => "taken";

    const response = await signUp(lastCode());

    const removed = lines.find((line) => line.message === "email_sign_up_user_removed");
    expect(response.status).toBe(422);
    expect((await errorOf(response)).code).toBe("code_invalid");
    expect(minter.users).toEqual([]);
    expect(removed?.level).toBe("warn");
    expect(removed?.fields?.userId).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("Given saving the account throws, when sign up runs, then the new Supabase user is deleted", async () => {
    const { askSignUpCode, signUp, lastCode, minter, logins } = setup();
    await askSignUpCode();
    logins.createAccount = async () => {
      throw new Error("database down");
    };

    const response = await signUp(lastCode());

    expect(response.status).toBe(500);
    expect(minter.users).toEqual([]);
  });

  it("Given the session minter fails after the user is made, when sign up runs, then that user is deleted and the retry makes exactly one", async () => {
    const minter = createFakeSessionMinter({ users: [] });
    const { askSignUpCode, signUp, lastCode } = setup({ minter });
    await askSignUpCode();
    minter.failMint("before_issue");

    await signUp(lastCode());
    const afterFail = minter.users.length;
    minter.failMint(null);
    await signUp(lastCode());

    expect(afterFail).toBe(0);
    expect(minter.users).toHaveLength(1);
  });

  it("Given the delete fails too, when sign up answers, then the user id is reported to clean by hand", async () => {
    const minter = createFakeSessionMinter({ users: [] });
    minter.removeUser = async () => {
      throw new Error("auth down");
    };
    const { askSignUpCode, signUp, lastCode, logins, errorReporter } = setup({ minter });
    await askSignUpCode();
    logins.createAccount = async () => "taken";

    await signUp(lastCode());

    const [userId] = minter.users.map((user) => user.id);
    expect(errorReporter.captured).toContainEqual(
      expect.objectContaining({
        context: expect.objectContaining({ alert: "email_sign_up_user_not_removed", userId }),
      }),
    );
  });
});

describe("Forgot password (B132)", () => {
  const account = { userId: USER_ID, email: EMAIL };

  it("Given a known email or username, when a reset is asked for, then a `password_reset` code goes to the account's proven email and the answer is 202", async () => {
    // Usernames come with B37; B132 knows names by login email only.
    const { askReset, email, codes } = setup({ accounts: [account] });

    const response = await askReset("Sam@Example.com");

    expect(response.status).toBe(202);
    expect(await response.json()).toEqual({ resendAfterSeconds: 30, expiresInSeconds: 600 });
    expect(email.sent.map((m) => m.to)).toEqual([EMAIL]);
    expect(email.sent[0]?.text).toMatch(CODE);
    expect(newestRow(codes)?.purpose).toBe("password_reset");
  });

  it("Given an unknown name, when a reset is asked for, then nothing is sent and the answer is the same 202 with the same body (choice 3)", async () => {
    const { askReset, email } = setup({ accounts: [account] });

    const known = await askReset(EMAIL);
    const unknown = await askReset("nobody@example.com");

    expect(unknown.status).toBe(202);
    expect(known.status).toBe(202);
    expect(await unknown.json()).toEqual(await known.json());
    expect(email.sent.map((m) => m.to)).toEqual([EMAIL]);
  });

  it("Given a reset answer, when it is read, then it holds no email, masked email or phone", async () => {
    const { askReset } = setup({ accounts: [account] });

    const response = await askReset(EMAIL);

    const text = await response.text();
    expect(response.status).toBe(202);
    expect(Object.keys(JSON.parse(text)).sort()).toEqual([
      "expiresInSeconds",
      "resendAfterSeconds",
    ]);
    expect(text).not.toMatch(/@|\*|example|\+1/);
  });

  it("Given an unknown name and a known name, when a reset is asked twice within 30 s for each, then both second answers are the same 429 `resend_too_soon` (choice 3)", async () => {
    const { askReset } = setup({ accounts: [account] });
    await askReset(EMAIL, "9.9.9.1");
    await askReset("nobody@example.com", "9.9.9.2");

    at(NOW + 10_000);
    const knownAgain = await askReset(EMAIL, "9.9.9.3");
    const unknownAgain = await askReset("nobody@example.com", "9.9.9.4");

    const known = await sameShape(knownAgain);
    expect(known).toMatchObject({ status: 429, code: "resend_too_soon" });
    expect(await sameShape(unknownAgain)).toEqual(known);
  });

  it("Given the right reset code and a valid new password, when the reset is confirmed, then the new password logs in and the answer holds a session", async () => {
    const { askReset, confirmReset, lastCode, logins, minter } = setup({ accounts: [account] });
    await askReset();

    const response = await confirmReset(lastCode());

    const hash = logins.logins.find((row) => row.userId === USER_ID)?.passwordHash ?? "";
    const hasher = createPasswordHasher();
    expect(response.status).toBe(200);
    expect(await sessionKeys(response)).toEqual(["accessToken", "expiresAt", "refreshToken"]);
    expect(minter.minted).toEqual([USER_ID]);
    expect(await hasher.verify(hash, NEW_PASSWORD)).toBe(true);
    expect(await hasher.verify(hash, PASSWORD)).toBe(false);
  });

  it("Given the new password is not saved (the login is gone), when the reset is confirmed, then no session is minted and the answer is `code_invalid` (B132 review)", async () => {
    const { askReset, confirmReset, lastCode, logins, minter } = setup({ accounts: [account] });
    await askReset();
    logins.savePassword = async () => false;

    const response = await confirmReset(lastCode());

    expect(response.status).toBe(422);
    expect((await errorOf(response)).code).toBe("code_invalid");
    expect(minter.minted).toEqual([]);
  });

  // B744 (spec 2026-12-26-2050-reset-saved-words): after the save the answer is `password_saved`.
  const savedHash = (logins: ReturnType<typeof createMemoryUserLoginStore>) =>
    logins.logins.find((row) => row.email === EMAIL)?.passwordHash ?? "";

  it("Given the session can't be made after the new password is saved, when the reset is confirmed, then the answer is 503 `password_saved`, the new password is the saved one, the code is not spent and the retry answers a session", async () => {
    const minter = createFakeSessionMinter({ users: [] });
    const { askReset, confirmReset, lastCode, logins, codes } = setup({
      accounts: [account],
      minter,
    });
    await askReset();
    minter.failMint("before_issue");

    const failed = await confirmReset(lastCode());
    const hash = savedHash(logins);
    const row = { ...newestRow(codes) };
    minter.failMint(null);
    const retry = await confirmReset(lastCode());

    expect(failed.status).toBe(503);
    expect((await errorOf(failed)).code).toBe("password_saved");
    expect(await createPasswordHasher().verify(hash, NEW_PASSWORD)).toBe(true);
    expect(row.usedAt).toBeNull();
    expect(retry.status).toBe(200);
    expect(await sessionKeys(retry)).toEqual(["accessToken", "expiresAt", "refreshToken"]);
  });

  it("Given the session may exist but its answer failed, when the reset is confirmed, then the answer is 503 `password_saved` and the code stays spent", async () => {
    const minter = createFakeSessionMinter({ users: [] });
    const { askReset, confirmReset, lastCode, logins, codes } = setup({
      accounts: [account],
      minter,
    });
    await askReset();
    minter.failMint("after_issue");

    const failed = await confirmReset(lastCode());
    const row = { ...newestRow(codes) };
    minter.failMint(null);
    const retry = await confirmReset(lastCode());

    expect(failed.status).toBe(503);
    expect((await errorOf(failed)).code).toBe("password_saved");
    expect(await createPasswordHasher().verify(savedHash(logins), NEW_PASSWORD)).toBe(true);
    expect(row.usedAt).not.toBeNull();
    expect((await errorOf(retry)).code).toBe("code_invalid");
  });

  it("Given the leaked-password check can't be reached, when the reset is confirmed, then the answer is 503 `auth_unavailable`, the old password still is the saved one and the code is not spent", async () => {
    const { askSignUpCode, signUp, askReset, confirmReset, lastCode, logins, codes, leaked } =
      setup();
    await askSignUpCode();
    await signUp(lastCode());
    await askReset();
    leaked.state.down = true;

    const failed = await confirmReset(lastCode());

    expect(failed.status).toBe(503);
    expect((await errorOf(failed)).code).toBe("auth_unavailable");
    expect(await createPasswordHasher().verify(savedHash(logins), PASSWORD)).toBe(true);
    expect(newestRow(codes)?.purpose).toBe("password_reset");
    expect(newestRow(codes)?.usedAt).toBeNull();
    expect(newestRow(codes)?.wrongTries).toBe(0);
  });

  it.each(["before_issue", "after_issue"] as const)(
    "Given the session can't be made, before or after it may exist (%s), when sign up is sent, then the answer is 503 `auth_unavailable`, never `password_saved`, and no account is saved",
    async (when) => {
      const minter = createFakeSessionMinter({ users: [] });
      const { askSignUpCode, signUp, lastCode, logins } = setup({ minter });
      await askSignUpCode();
      minter.failMint(when);

      const failed = await signUp(lastCode());

      expect(failed.status).toBe(503);
      expect((await errorOf(failed)).code).toBe("auth_unavailable");
      expect(logins.logins).toEqual([]);
    },
  );

  it.each([
    ["a wrong code", EMAIL, wrong],
    ["an unknown name", OTHER_EMAIL, (code: string) => code],
  ])(
    "Given a wrong code or an unknown name while sessions can't be made (%s), when the reset is confirmed, then the answer is 422 `code_invalid`, never `password_saved`",
    async (_case, name, typed) => {
      const minter = createFakeSessionMinter({ users: [] });
      const { askReset, confirmReset, lastCode } = setup({ accounts: [account], minter });
      await askReset();
      minter.failMint("before_issue");

      const response = await confirmReset(typed(lastCode()), { name });

      expect(response.status).toBe(422);
      expect((await errorOf(response)).code).toBe("code_invalid");
    },
  );

  it("Given a reset or a cleared lockout, when code counts are read, then send and try counts are not reset", async () => {
    // The lockout comes with B37; B132 checks that a reset keeps the code counts.
    const { askReset, confirmReset, lastCode, codes } = setup({ accounts: [account] });
    await askReset();
    await confirmReset(wrong(lastCode()));
    const done = await confirmReset(lastCode());
    const tries = newestRow(codes)?.wrongTries;
    const verifyCalls = codes.verifyAttempts.length;

    at(NOW + 10_000);
    const again = await askReset();

    expect(done.status).toBe(200);
    expect(tries).toBe(1);
    expect(verifyCalls).toBe(2);
    expect(codes.codes).toHaveLength(1);
    expect(again.status).toBe(429);
    expect((await errorOf(again)).code).toBe("resend_too_soon");
  });
});

// Spec: agent-os/specs/2026-12-23-0034-forgot-password-same-answer. AppDeps `sleep` is the wait
// before a reset answers, counted from when the request is stored.
describe("Forgot password hides a failed send (B468)", () => {
  const account = { userId: USER_ID, email: EMAIL };
  const UNKNOWN = "nobody@example.com";
  const RESET_WAIT_MS = 2_000;
  const FAILED = "email_code_send_failed";

  /** An email vendor that does this on each send, and what it was asked to send. */
  function vendor(send: () => Promise<{ providerMessageId: string }>) {
    const tried: EmailMessage[] = [];
    const sender: EmailSender = {
      send(message) {
        tried.push(message);
        return send();
      },
    };
    return { tried, sender };
  }
  const answersFast = async () => ({ providerMessageId: "sent-1" });
  // The vendor text holds the address, as a real one may.
  const failsFast = async () => {
    throw new Error(`mailbox ${EMAIL} refused`);
  };
  const neverAnswers = () => new Promise<never>(() => undefined);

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
  const SENT = { status: 202, body: { resendAfterSeconds: 30, expiresInSeconds: 600 } };

  const failures = ({ lines, errorReporter }: ReturnType<typeof setup>) => ({
    lines: lines.filter((line) => line.level === "error"),
    alerts: errorReporter.captured,
  });

  it("Given the email vendor fails, when a reset is asked for a known and an unknown name, then both get the same 202 with the same body", async () => {
    const { tried, sender } = vendor(failsFast);
    const { askReset } = setup({ accounts: [account], email: sender });

    const known = await bodyOf(await askReset(EMAIL));
    const unknown = await bodyOf(await askReset(UNKNOWN));

    expect(tried.map((message) => message.to)).toEqual([EMAIL]);
    expect(known).toEqual(SENT);
    expect(unknown).toEqual(SENT);
  });

  it("Given the email vendor fails on a reset, when the logs and alerts are read, then there is one `email_code_send_failed` error line and one alert, and neither holds the name, address or code", async () => {
    const { tried, sender } = vendor(failsFast);
    const app = setup({ accounts: [account], email: sender });
    const login = app.logins.logins[0];
    if (login) login.username = "sam_the_locksmith";

    const response = await app.askReset("sam_the_locksmith");

    const { lines, alerts } = failures(app);
    const code = tried[0]?.text.match(CODE)?.[1] ?? "no code made";
    expect(response.status).toBe(202);
    expect(lines.map((line) => line.message)).toEqual([FAILED]);
    expect(lines[0]?.fields).toMatchObject({ reason: "failed" });
    expect(alerts).toHaveLength(1);
    expect(alerts[0]?.context).toMatchObject({ alert: FAILED, reason: "failed" });
    // The request id is random and may hold any 6 digits by chance: read without it.
    const written = [...lines, ...alerts.flatMap((a) => [String(a.error), a.context])]
      .map((part) => JSON.stringify(part, (key, value) => (key === "requestId" ? "" : value)))
      .join(" ");
    for (const raw of ["sam_the_locksmith", EMAIL, "mailbox", code]) {
      expect(written).not.toContain(raw);
    }
  });

  it("Given a reset email failed, when the same name asks again within 30 s, then the answer is 429 `resend_too_soon`, the same as for an unknown name", async () => {
    const { askReset } = setup({ accounts: [account], email: vendor(failsFast).sender });
    const first = [await askReset(EMAIL, "9.9.9.1"), await askReset(UNKNOWN, "9.9.9.2")];

    at(NOW + 29_000);
    const knownAgain = await sameShape(await askReset(EMAIL, "9.9.9.3"));
    const unknownAgain = await sameShape(await askReset(UNKNOWN, "9.9.9.4"));

    expect(first.map((response) => response.status)).toEqual([202, 202]);
    expect(knownAgain).toMatchObject({ status: 429, code: "resend_too_soon" });
    expect(unknownAgain).toEqual(knownAgain);
  });

  it.each([
    { how: "answers fast", send: answersFast, logged: [] },
    { how: "fails fast", send: failsFast, logged: [FAILED] },
    { how: "never answers", send: neverAnswers, logged: [FAILED] },
  ])(
    "Given a vendor that $how, when a reset is asked for a known and an unknown name, then both answer after the same fixed 2 s",
    async ({ send, logged }) => {
      const { tried, sender } = vendor(send);
      const wait = ownWait();
      const app = setup({ accounts: [account], email: sender, sleep: wait.sleep });

      const asking = [app.askReset(EMAIL, IP), app.askReset(UNKNOWN, OTHER_IP)];
      const early = await Promise.all(asking.map(answerByNow));
      const triedEarly = tried.map((message) => message.to);
      const lengths = [...wait.lengths];
      wait.end();
      const answers = await Promise.all(asking.map(answerByNow));

      expect(lengths).toEqual([RESET_WAIT_MS, RESET_WAIT_MS]);
      expect(early).toEqual([null, null]);
      // The known name's email goes out inside the wait, not after it.
      expect(triedEarly).toEqual([EMAIL]);
      expect(answers.map((response) => response?.status)).toEqual([202, 202]);
      // Nobody waits a second time.
      expect(wait.lengths).toHaveLength(2);
      const { lines, alerts } = failures(app);
      expect(lines.map((line) => line.message)).toEqual(logged);
      expect(alerts.map((alert) => alert.context?.alert)).toEqual(logged);
    },
  );

  it("Given a reset email still sending after 2 s, when the API answers, then it is the same 202 and the failure is logged and alerted once", async () => {
    const wait = ownWait();
    const app = setup({
      accounts: [account],
      email: vendor(neverAnswers).sender,
      sleep: wait.sleep,
    });

    const asking = app.askReset(EMAIL);
    await letItRun();
    wait.end();
    const answer = await answerByNow(asking);

    const { lines, alerts } = failures(app);
    expect(await bodyOf(answer)).toEqual(SENT);
    expect(lines.map((line) => line.message)).toEqual([FAILED]);
    expect(lines[0]?.fields).toMatchObject({ reason: "too_slow" });
    expect(alerts.map((alert) => alert.context?.alert)).toEqual([FAILED]);
    expect(alerts[0]?.context).toMatchObject({ reason: "too_slow" });
  });

  it("Given a reset email that fails after the API answered, when the error comes, then it is caught and nothing more is logged or alerted", async () => {
    let failNow: (error: Error) => void = () => undefined;
    const failsLate = () =>
      new Promise<never>((_done, fail) => {
        failNow = fail;
      });
    const wait = ownWait();
    const app = setup({
      accounts: [account],
      email: vendor(failsLate).sender,
      sleep: wait.sleep,
    });
    const uncaught: unknown[] = [];
    const onUncaught = (error: unknown) => uncaught.push(error);
    process.on("unhandledRejection", onUncaught);
    onTestFinished(() => {
      process.off("unhandledRejection", onUncaught);
    });
    const asking = app.askReset(EMAIL);
    await letItRun();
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

  it("Given the email vendor fails, when a sign up code is asked for a free and a taken address, then both get the same 503 `email_unavailable`", async () => {
    const { tried, sender } = vendor(failsFast);
    const { askSignUpCode } = setup({ accounts: [account], email: sender });

    const free = await sameShape(await askSignUpCode(OTHER_EMAIL));
    const taken = await sameShape(await askSignUpCode(EMAIL));

    expect(tried.map((message) => message.to)).toEqual([OTHER_EMAIL, EMAIL]);
    expect(free).toMatchObject({ status: 503, code: "email_unavailable" });
    expect(taken).toEqual(free);
  });
});

describe("Code limits per purpose (B411)", () => {
  // Dani has an account with this login email.
  const DANI = [{ userId: USER_ID, email: EMAIL }];
  const UNKNOWN = OTHER_EMAIL;
  type Ask = (address: string, ip: string) => Response | Promise<Response>;

  /** Status and body, without the answer's own requestId, to compare two answers. */
  const answerOf = async (response: Response) => {
    const body = (await response.json()) as { error?: { requestId?: string } };
    if (body.error) delete body.error.requestId;
    return { status: response.status, body };
  };
  /** Asks 31 seconds apart, each from its own IP: only the hourly cap of the address can refuse. */
  const askTimes = async (times: number, ask: Ask, address = EMAIL) => {
    const answers = [];
    for (let i = 0; i < times; i++) {
      answers.push(await answerOf(await ask(address, `10.4.${times}.${i}`)));
      at(Date.now() + 31_000);
    }
    return answers;
  };
  const allPassed = (answers: { status: number }[]) =>
    expect(answers.map((a) => a.status)).toEqual(answers.map(() => 202));

  it("Given a stranger asked for 5 sign up codes for Dani's email in the last hour, when Dani asks for a password reset, then she gets 202 and the reset code goes out", async () => {
    const { askSignUpCode, askReset, email } = setup({ accounts: DANI });
    allPassed(await askTimes(5, askSignUpCode));

    const response = await askReset(EMAIL, OTHER_IP);

    expect(response.status, await response.clone().text()).toBe(202);
    expect(email.sent).toHaveLength(6);
    expect(email.sent.at(-1)?.to).toBe(EMAIL);
    expect(email.sent.at(-1)?.text).toMatch(/code to reset your password is \d{6}\b/);
  });

  it("Given 5 password resets for Dani's email in the last hour, when a 6th is asked from another IP, then the answer is 429 rate_limited and no email goes out", async () => {
    const { askReset, email } = setup({ accounts: DANI });
    allPassed(await askTimes(5, askReset));

    const response = await askReset(EMAIL, OTHER_IP);

    expect(response.status).toBe(429);
    expect((await errorOf(response)).code).toBe("rate_limited");
    expect(email.sent).toHaveLength(5);
  });

  it("Given one email with an account, when sign up codes and resets for it are asked from many IPs for one hour, then at most 10 emails go to it", async () => {
    const { askSignUpCode, askReset, email } = setup({ accounts: DANI });

    for (let i = 0; i < 14; i++) {
      at(NOW + i * 4 * MINUTE);
      await askSignUpCode(EMAIL, `10.5.1.${i}`);
      await askReset(EMAIL, `10.5.2.${i}`);
    }

    // Exactly the ceiling: 5 of each purpose, neither used up by the other.
    const notices = email.sent.filter((m) => /already have an account/i.test(m.text));
    expect(email.sent.every((m) => m.to === EMAIL)).toBe(true);
    expect({ all: email.sent.length, notices: notices.length }).toEqual({ all: 10, notices: 5 });
  });

  it("Given Dani's email and an unknown email, when 6 resets are asked for each, then both get the same answers: five 202, then 429 rate_limited", async () => {
    const { askReset } = setup({ accounts: DANI });

    const forDani = await askTimes(6, askReset, EMAIL);
    const forUnknown = await askTimes(6, askReset, UNKNOWN);

    expect(forDani.map((a) => a.status)).toEqual([202, 202, 202, 202, 202, 429]);
    expect(forDani.at(-1)?.body).toMatchObject({ error: { code: "rate_limited" } });
    expect(forUnknown).toEqual(forDani);
  });

  it("Given Dani's email and a free email, when 6 sign up codes are asked for each, then both get the same answers: five 202, then 429 rate_limited", async () => {
    const { askSignUpCode } = setup({ accounts: DANI });

    const forDani = await askTimes(6, askSignUpCode, EMAIL);
    const forFree = await askTimes(6, askSignUpCode, UNKNOWN);

    expect(forDani.map((a) => a.status)).toEqual([202, 202, 202, 202, 202, 429]);
    expect(forDani.at(-1)?.body).toMatchObject({ error: { code: "rate_limited" } });
    expect(forFree).toEqual(forDani);
  });
});

// B281: the log in at the end of forgot password takes the install's device id like password
// log in; the password_reset login row keeps only its HMAC.
// Spec: agent-os/specs/2026-12-19-1145-reset-device-id
describe("POST /auth/password-resets/confirm: device id (B281)", () => {
  const account = { userId: USER_ID, email: EMAIL };
  const DEVICE = "0193b6a0-7c00-7000-8000-000000000281";
  const deviceHmac = (id: string) =>
    createHmac("sha256", SECRET).update(`device:${id}`).digest("hex");
  const resetRows = (logins: ReturnType<typeof createMemoryUserLoginStore>) =>
    logins.methods.filter((row) => row.method === "password_reset");

  it("Given a right code and an allowed password with a deviceId, when it is posted, then 200 and the password_reset login row keeps the device's hmac, never the raw id", async () => {
    const { askReset, confirmReset, lastCode, logins } = setup({ accounts: [account] });
    await askReset();

    const response = await confirmReset(lastCode(), { deviceId: DEVICE });

    expect(response.status).toBe(200);
    expect(resetRows(logins)).toEqual([
      { userId: USER_ID, method: "password_reset", deviceHmac: deviceHmac(DEVICE) },
    ]);
    expect(JSON.stringify(logins.methods)).not.toContain(DEVICE);
  });

  it("Given a right code with no deviceId, when it is posted, then 200 and the login row has no device", async () => {
    const { askReset, confirmReset, lastCode, logins } = setup({ accounts: [account] });
    await askReset();

    const response = await confirmReset(lastCode());

    expect(response.status).toBe(200);
    expect(resetRows(logins)).toHaveLength(1);
    expect(resetRows(logins)[0]).not.toHaveProperty("deviceHmac");
  });

  it("Given a deviceId that is not a UUID, when it is posted, then 400 validation_failed, no code try is spent and the password is not changed", async () => {
    const { askReset, confirmReset, lastCode, logins, codes } = setup({ accounts: [account] });
    await askReset();

    const response = await confirmReset(lastCode(), { deviceId: "iphone-of-sam" });

    expect(response.status).toBe(400);
    expect((await errorOf(response)).code).toBe("validation_failed");
    expect(codes.verifyAttempts).toEqual([]);
    expect(newestRow(codes)?.usedAt).toBeNull();
    expect(logins.logins.find((row) => row.userId === USER_ID)?.passwordHash).toBeNull();
    expect(resetRows(logins)).toEqual([]);
  });

  it("Given a wrong code with a deviceId, when it is posted, then 422 code_invalid and no login row is written", async () => {
    const { askReset, confirmReset, lastCode, logins } = setup({ accounts: [account] });
    await askReset();

    const response = await confirmReset(wrong(lastCode()), { deviceId: DEVICE });

    expect(response.status).toBe(422);
    expect((await errorOf(response)).code).toBe("code_invalid");
    expect(resetRows(logins)).toEqual([]);
  });

  it("Given a refused password with a deviceId, when it is posted, then 422 password_rejected and no login row is written", async () => {
    const { askReset, confirmReset, lastCode, logins } = setup({ accounts: [account] });
    await askReset();

    const response = await confirmReset(lastCode(), { password: LEAKED, deviceId: DEVICE });

    expect(response.status).toBe(422);
    expect((await errorOf(response)).code).toBe("password_rejected");
    expect(resetRows(logins)).toEqual([]);
  });
});

// Both sign up answers send one email, so neither waits (B132, choice 3).
describe("Sign up code timing (B132, choice 3)", () => {
  it("Given a free and a taken address, when each asks for a sign up code, then both send one email and neither waits", async () => {
    const slept: number[] = [];
    const sleep = (ms: number) => {
      slept.push(ms);
      return noWait(ms);
    };
    const { askSignUpCode, email } = setup({
      accounts: [{ userId: USER_ID, email: EMAIL }],
      sleep,
    });

    await askSignUpCode(EMAIL, IP);
    await askSignUpCode(OTHER_EMAIL, OTHER_IP);

    expect(email.sent.map((m) => m.to)).toEqual([EMAIL, OTHER_EMAIL]);
    expect(slept).toEqual([]);
  });
});

const silent: Logger = {
  debug: () => undefined,
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
  fatal: () => undefined,
  child: () => silent,
};

/** The use case's deps, to run a sign up with no route. */
function useCaseDeps() {
  return {
    store: createMemoryEmailCodeStore(),
    logins: createMemoryUserLoginStore([{ userId: USER_ID, email: EMAIL }]),
    email: createFakeEmailSender(),
    sessions: createFakeSessionMinter(),
    hasher: createPasswordHasher(),
    leakedPasswords: { isLeaked: async () => false },
    rateLimits: createMemoryRateLimits(),
    // Plain stand-ins for the HMACs.
    hmac: Object.assign((kind: string, value: string) => `${kind}:${value}`, {
      same: (a: string, b: string) => a === b,
    }) as LimitsHmac,
    attempts: createMemoryLoginAttemptStore(),
    newCode: () => "123456",
    logger: silent,
    errorReporter: createFakeErrorReporter(),
  };
}

describe("Leaked-password lookup fails (B132 review)", () => {
  it("Given the lookup throws, when sign up runs, then the try-again error keeps the lookup error as its cause", async () => {
    const deps = useCaseDeps();
    const lookupError = new Error("Leaked-password lookup failed (TimeoutError)");
    deps.leakedPasswords.isLeaked = async () => {
      throw lookupError;
    };

    const error = await signUpUseCase(deps)(
      { email: "new@example.com", code: "123456", password: "blue-van-keys-42", name: "Sam" },
      "1.2.3.4",
    ).then(
      () => null,
      (failed: unknown) => failed,
    );

    expect(error).toBeInstanceOf(LoginUnavailable);
    expect((error as Error).cause).toBe(lookupError);
  });
});

describe("The safe reason of a failed code email (B555)", () => {
  const VENDOR_TEXT = `mailbox ${EMAIL} refused`;
  const fromPort = (reason: "rejected" | "not_allowed" | "unavailable") =>
    Object.assign(new EmailSendFailed(reason, 422), { message: VENDOR_TEXT });

  // Sign up answers with the error; a reset hides it. Each has its own send.
  it.each([
    { asked: "sign_up", from: "rejected", error: fromPort("rejected"), reason: "rejected" },
    {
      asked: "sign_up",
      from: "not_allowed",
      error: fromPort("not_allowed"),
      reason: "not_allowed",
    },
    {
      asked: "sign_up",
      from: "unavailable",
      error: fromPort("unavailable"),
      reason: "unavailable",
    },
    { asked: "sign_up", from: "no port", error: new Error(VENDOR_TEXT), reason: "failed" },
    { asked: "reset", from: "rejected", error: fromPort("rejected"), reason: "rejected" },
    { asked: "reset", from: "not_allowed", error: fromPort("not_allowed"), reason: "not_allowed" },
    { asked: "reset", from: "unavailable", error: fromPort("unavailable"), reason: "unavailable" },
    { asked: "reset", from: "no port", error: new Error(VENDOR_TEXT), reason: "failed" },
  ])(
    "Given a login code email ($asked) that fails with $from, when the log and the report are read, then the line has reason `$reason` and neither holds the address, the code or the vendor's text",
    async ({ asked, error, reason }) => {
      const tried: EmailMessage[] = [];
      const email: EmailSender = {
        async send(message) {
          tried.push(message);
          throw error;
        },
      };
      const accounts = asked === "reset" ? [{ userId: USER_ID, email: EMAIL }] : [];
      const { askSignUpCode, askReset, lines, errorReporter } = setup({ accounts, email });

      await (asked === "reset" ? askReset() : askSignUpCode());

      const failed = lines.filter((line) => line.message === "email_code_send_failed");
      expect(failed).toHaveLength(1);
      expect(failed[0]?.fields).toMatchObject({ reason });
      expect(errorReporter.captured).toHaveLength(1);
      const code = tried[0]?.text.match(CODE)?.[1] ?? "no code made";
      // The request id is random and may hold any 6 digits by chance: read without it.
      const written = [...lines, ...errorReporter.captured.flatMap((a) => [String(a.error), a])]
        .map((part) => JSON.stringify(part, (key, value) => (key === "requestId" ? "" : value)))
        .join(" ");
      for (const raw of [EMAIL, "mailbox", code]) expect(written).not.toContain(raw);
    },
  );
});
