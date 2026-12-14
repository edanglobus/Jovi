import { describe, expect, it } from "vitest";
import { createFakeDb } from "../../platform/db";
import type { LogFields, Logger } from "../../platform/logger";
import { createFakeErrorReporter } from "../../platform/monitoring";
import { createFakeSessionMinter, createSessionMinter, createSupabaseSessionMinter } from "./index";

const URL = "https://abc.supabase.co";
const SECRET_KEY = "sb_secret_test0123456789";
const USER = "0193b6a0-7c00-7000-8000-0000000042a1";
const PHONE = "+15551234567";
const PLACEHOLDER = "0193b6a0-7c00-7000-8000-0000000042e1@login.invalid";
const HASHED_TOKEN = "hashed-token-value-1";
const EMAIL_OTP = "email-otp-value-1";
const ACTION_LINK = "https://abc.supabase.co/auth/v1/verify?token=action-link-value-1";
const EXPIRES_AT = 1797364800; // 2026-12-15T00:00:00Z

interface FakeCall {
  method: string;
  path: string;
  body: Record<string, unknown> | undefined;
  headers: Headers;
}

type Answer = { status: number; body: unknown };

/** A fake Supabase Auth: answers by "METHOD /path" and keeps every request. No network. */
function fakeSupabase(answers: Record<string, Answer | ((call: FakeCall) => Answer)>) {
  const calls: FakeCall[] = [];
  const fetch = async (input: string | URL | Request, init?: RequestInit) => {
    const url = new globalThis.URL(String(input instanceof Request ? input.url : input));
    const method = (
      init?.method ?? (input instanceof Request ? input.method : "GET")
    ).toUpperCase();
    const text = typeof init?.body === "string" ? init.body : undefined;
    const call: FakeCall = {
      method,
      path: url.pathname,
      body: text ? JSON.parse(text) : undefined,
      headers: new Headers(init?.headers),
    };
    calls.push(call);
    const key = `${method} ${url.pathname}`;
    const found = answers[key] ?? Object.entries(answers).find(([k]) => key.startsWith(k))?.[1];
    const answer = typeof found === "function" ? found(call) : found;
    if (!answer) return new Response(JSON.stringify({ msg: "not faked" }), { status: 500 });
    return new Response(JSON.stringify(answer.body), {
      status: answer.status,
      headers: { "content-type": "application/json" },
    });
  };
  return { fetch: fetch as typeof globalThis.fetch, calls };
}

const linkAnswer: Answer = {
  status: 200,
  body: {
    id: USER,
    email: PLACEHOLDER,
    action_link: ACTION_LINK,
    email_otp: EMAIL_OTP,
    hashed_token: HASHED_TOKEN,
    verification_type: "magiclink",
  },
};
const verifyAnswer: Answer = {
  status: 200,
  body: {
    access_token: "access-1",
    refresh_token: "refresh-1",
    expires_at: EXPIRES_AT,
    expires_in: 3600,
    token_type: "bearer",
    user: { id: USER, email: PLACEHOLDER, phone: PHONE.slice(1) },
  },
};
const userAnswer = (email: string | null): Answer => ({
  status: 200,
  body: { id: USER, email, phone: PHONE.slice(1) },
});

interface Stored {
  email: string | null;
  userIdByPhone?: string | null;
  removed?: boolean;
}

/** identity.login_emails and identity.users as the adapter reads them. */
function fakeDb(stored: Stored) {
  return createFakeDb((text) => {
    if (text.includes("phone_is_removed")) {
      return [{ removed: stored.removed === true }];
    }
    if (text.includes("user_id_by_phone")) {
      const id = stored.userIdByPhone ?? null;
      return [{ user_id_by_phone: id, user_id: id, id }];
    }
    if (text.includes("login_email_of")) {
      return [{ email: stored.email }];
    }
    return [];
  });
}

function captureLogger() {
  const lines: { level: string; message: string; fields: LogFields | undefined }[] = [];
  const at =
    (level: string) =>
    (message: string, fields?: LogFields): void => {
      lines.push({ level, message, fields });
    };
  const logger: Logger = {
    debug: at("debug"),
    info: at("info"),
    warn: at("warn"),
    error: at("error"),
    fatal: at("fatal"),
    child: () => logger,
  };
  return { logger, lines };
}

function build(
  answers: Record<string, Answer | ((call: FakeCall) => Answer)>,
  stored: Stored = { email: PLACEHOLDER },
) {
  const supabase = fakeSupabase(answers);
  const db = fakeDb(stored);
  const { logger, lines } = captureLogger();
  const errorReporter = createFakeErrorReporter();
  const minter = createSupabaseSessionMinter({
    url: URL,
    secretKey: SECRET_KEY,
    fetch: supabase.fetch,
    db,
    logger,
    errorReporter,
  });
  return { minter, calls: supabase.calls, db, lines, errorReporter };
}

const linkCalls = (calls: FakeCall[]) =>
  calls.filter((call) => call.path.endsWith("/admin/generate_link"));

/** Everything an error can show: message, cause, stack and its own fields. */
function errorText(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  const cause = (error as { cause?: unknown }).cause;
  return [error.message, error.stack, JSON.stringify(error), cause ? errorText(cause) : ""].join(
    "\n",
  );
}

describe("Supabase session minter: mint (B42)", () => {
  it("given a user id, when a session is minted, then the adapter reads GET /admin/users/{id}, calls generate_link (magiclink) then verify with the hashed_token, and returns only access token, refresh token and expiry", async () => {
    const { minter, calls } = build({
      [`GET /auth/v1/admin/users/${USER}`]: userAnswer(PLACEHOLDER),
      "POST /auth/v1/admin/generate_link": linkAnswer,
      "POST /auth/v1/verify": verifyAnswer,
    });

    const session = await minter.mint(USER);

    expect(session).toEqual({
      accessToken: "access-1",
      refreshToken: "refresh-1",
      expiresAt: new Date(EXPIRES_AT * 1000).toISOString(),
    });
    expect(calls.map((call) => `${call.method} ${call.path}`)).toEqual([
      `GET /auth/v1/admin/users/${USER}`,
      "POST /auth/v1/admin/generate_link",
      "POST /auth/v1/verify",
    ]);
    expect(calls[1]?.body).toMatchObject({ type: "magiclink", email: PLACEHOLDER });
    expect(calls[2]?.body).toMatchObject({ type: "magiclink", token_hash: HASHED_TOKEN });
  });

  it("given a missing user, when a session is minted, then it fails closed with no link made", async () => {
    const { minter, calls } = build({
      [`GET /auth/v1/admin/users/${USER}`]: { status: 404, body: { msg: "User not found" } },
      "POST /auth/v1/admin/generate_link": linkAnswer,
      "POST /auth/v1/verify": verifyAnswer,
    });

    const minting = minter.mint(USER);

    await expect(minting).rejects.toThrow();
    expect(linkCalls(calls)).toEqual([]);
  });

  it("given a user whose email is not the placeholder in identity.login_emails, when a session is minted, then it refuses, makes no link and reports an alert", async () => {
    const { minter, calls, errorReporter } = build({
      [`GET /auth/v1/admin/users/${USER}`]: userAnswer("ann@example.com"),
      "POST /auth/v1/admin/generate_link": linkAnswer,
      "POST /auth/v1/verify": verifyAnswer,
    });

    const minting = minter.mint(USER);

    await expect(minting).rejects.toThrow();
    expect(linkCalls(calls)).toEqual([]);
    expect(errorReporter.captured).toHaveLength(1);
  });

  it("given generate_link or verify fails, when the error is logged, then no hashed_token, email_otp, action_link or secret key is in the log or the error (fake logger)", async () => {
    const echo = (call: FakeCall): Answer => ({
      status: 500,
      body: {
        msg: `boom ${JSON.stringify(call.body)} ${call.headers.get("authorization") ?? ""}`,
        hashed_token: HASHED_TOKEN,
        email_otp: EMAIL_OTP,
        action_link: ACTION_LINK,
      },
    });
    const linkFails = build({
      [`GET /auth/v1/admin/users/${USER}`]: userAnswer(PLACEHOLDER),
      "POST /auth/v1/admin/generate_link": echo,
    });
    const verifyFails = build({
      [`GET /auth/v1/admin/users/${USER}`]: userAnswer(PLACEHOLDER),
      "POST /auth/v1/admin/generate_link": linkAnswer,
      "POST /auth/v1/verify": echo,
    });

    const errors = await Promise.all(
      [linkFails, verifyFails].map((side) =>
        side.minter.mint(USER).then(
          () => null,
          (e) => e,
        ),
      ),
    );

    const leaks = [HASHED_TOKEN, EMAIL_OTP, ACTION_LINK, "action-link-value-1", SECRET_KEY];
    for (const [i, side] of [linkFails, verifyFails].entries()) {
      expect(errors[i]).toBeInstanceOf(Error);
      const seen = `${errorText(errors[i])}\n${JSON.stringify(side.lines)}\n${JSON.stringify(
        side.errorReporter.captured.map((c) => ({ e: errorText(c.error), ctx: c.context })),
      )}`;
      for (const leak of leaks) expect(seen).not.toContain(leak);
    }
  });
});

describe("Supabase session minter: ensurePhoneUser (B42)", () => {
  it('given admin create answers "phone exists", when ensurePhoneUser runs, then it looks the user id up with identity.user_id_by_phone (over auth.users) and creates nothing', async () => {
    const { minter, calls, db } = build(
      {
        "POST /auth/v1/admin/users": {
          status: 422,
          body: { code: "phone_exists", msg: "Phone number already registered by another user" },
        },
        [`GET /auth/v1/admin/users/${USER}`]: userAnswer(PLACEHOLDER),
      },
      { email: PLACEHOLDER, userIdByPhone: USER },
    );

    const userId = await minter.ensurePhoneUser(PHONE);

    expect(userId).toBe(USER);
    expect(calls.filter((call) => call.method === "POST")).toHaveLength(1);
    expect(calls.filter((call) => call.method === "PUT")).toEqual([]);
    expect(db.calls.some((call) => call.text.includes("user_id_by_phone"))).toBe(true);
    expect(db.calls.some((call) => call.text.includes("identity.save_login_email"))).toBe(false);
  });

  it("given a user with no placeholder email (made by Supabase phone OTP), when ensurePhoneUser runs, then one admin update gives a placeholder and it is stored in identity.login_emails", async () => {
    const { minter, calls, db } = build(
      {
        "POST /auth/v1/admin/users": {
          status: 422,
          body: { code: "phone_exists", msg: "Phone number already registered by another user" },
        },
        [`GET /auth/v1/admin/users/${USER}`]: userAnswer(null),
        [`PUT /auth/v1/admin/users/${USER}`]: (call) => ({
          status: 200,
          body: { id: USER, email: call.body?.email, phone: PHONE.slice(1) },
        }),
      },
      { email: null, userIdByPhone: USER },
    );

    const userId = await minter.ensurePhoneUser(PHONE);

    const updates = calls.filter((call) => call.method === "PUT");
    const email = String(updates[0]?.body?.email);
    expect(userId).toBe(USER);
    expect(updates).toHaveLength(1);
    expect(email).toMatch(/^[0-9a-f-]{36}@login\.invalid$/);
    expect(updates[0]?.body).toMatchObject({ email_confirm: true });
    expect(
      db.calls.some(
        (call) => call.text.includes("identity.save_login_email") && call.params.includes(email),
      ),
    ).toBe(true);
  });
});

describe("Supabase session minter: more ensurePhoneUser cases (B42)", () => {
  const phoneExists: Answer = {
    status: 422,
    body: { code: "phone_exists", msg: "Phone number already registered by another user" },
  };

  it("given a user who already has a real email and no placeholder, when ensurePhoneUser runs, then the email is never overwritten and nothing is stored", async () => {
    const { minter, calls, db } = build(
      {
        "POST /auth/v1/admin/users": phoneExists,
        [`GET /auth/v1/admin/users/${USER}`]: userAnswer("ann@example.com"),
        [`PUT /auth/v1/admin/users/${USER}`]: userAnswer(PLACEHOLDER),
      },
      { email: null, userIdByPhone: USER },
    );

    const userId = await minter.ensurePhoneUser(PHONE);

    expect(userId).toBe(USER);
    expect(calls.filter((call) => call.method === "PUT")).toEqual([]);
    expect(db.calls.some((call) => call.text.includes("identity.save_login_email"))).toBe(false);
  });

  it("given a phone held only by a removed person, when ensurePhoneUser runs, then it answers no user and makes no Supabase call (interim answer until issue #130)", async () => {
    const { minter, calls } = build({}, { email: null, removed: true });

    const userId = await minter.ensurePhoneUser(PHONE);

    expect(userId).toBeNull();
    expect(calls).toEqual([]);
  });

  it("given two first logins for one new number at once, when both run, then one user exists and both get a session for it", async () => {
    let created = false;
    const { minter, calls } = build(
      {
        "POST /auth/v1/admin/users": (call) => {
          if (created) return phoneExists;
          created = true;
          return { status: 200, body: { id: USER, email: call.body?.email } };
        },
        [`GET /auth/v1/admin/users/${USER}`]: userAnswer(PLACEHOLDER),
        "POST /auth/v1/admin/generate_link": linkAnswer,
        "POST /auth/v1/verify": verifyAnswer,
      },
      { email: PLACEHOLDER, userIdByPhone: USER },
    );

    const sessions = await Promise.all(
      [1, 2].map(async () => minter.mint(String(await minter.ensurePhoneUser(PHONE)))),
    );

    const creates = calls.filter((call) => call.method === "POST" && call.path.endsWith("/users"));
    expect(creates).toHaveLength(2);
    expect(new Set(calls.filter((c) => c.method === "GET").map((c) => c.path))).toEqual(
      new Set([`/auth/v1/admin/users/${USER}`]),
    );
    expect(sessions.map((session) => session.accessToken)).toEqual(["access-1", "access-1"]);
  });
});

describe("Picking the session minter (B42)", () => {
  it("given no SUPABASE_URL or no SUPABASE_SECRET_KEY, or a key not starting with sb_secret_, when the minter is built, then it is the unavailable minter (verify answers 503)", async () => {
    const supabase = fakeSupabase({});
    const deps = {
      fetch: supabase.fetch,
      db: fakeDb({ email: PLACEHOLDER }),
      logger: captureLogger().logger,
      errorReporter: createFakeErrorReporter(),
    };
    const configs = [
      { SUPABASE_URL: undefined, SUPABASE_SECRET_KEY: SECRET_KEY },
      { SUPABASE_URL: URL, SUPABASE_SECRET_KEY: undefined },
      { SUPABASE_URL: URL, SUPABASE_SECRET_KEY: "eyJhbGciOiJIUzI1NiJ9.service-role" },
    ];

    const results = await Promise.all(
      configs.map((config) =>
        createSessionMinter(config, deps)
          .mint(USER)
          .then(
            () => null,
            (e) => e,
          ),
      ),
    );

    for (const error of results) {
      expect(error).toMatchObject({ code: "auth_unavailable", status: 503 });
    }
    expect(supabase.calls).toEqual([]);
  });

  it("given a session is minted, when it is logged, then the log is session.minted with user id and method sms_code and nothing else personal", async () => {
    const { logger, lines } = captureLogger();
    const minter = createFakeSessionMinter({ logger });

    await minter.mint(USER);

    const minted = lines.filter((line) => line.message === "session.minted");
    expect(minted).toEqual([
      { level: "info", message: "session.minted", fields: { userId: USER, method: "sms_code" } },
    ]);
  });
});
