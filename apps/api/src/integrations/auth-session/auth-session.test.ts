import { afterEach, describe, expect, it, vi } from "vitest";
import { createFakeDb } from "../../platform/db";
import type { LogFields, Logger } from "../../platform/logger";
import { createFakeErrorReporter } from "../../platform/monitoring";
import { createFakeSessionMinter, createSessionMinter, createSupabaseSessionMinter } from "./index";
import { sessionMayExist } from "./unavailable";

const URL = "https://abc.supabase.co";
const SECRET_KEY = "sb_secret_fake_test_key";
const USER = "0193b6a0-7c00-7000-8000-0000000042a1";
const PHONE = "+15551234567";
const PLACEHOLDER = "0193b6a0-7c00-7000-8000-0000000042e1@login.invalid";
const HASHED_TOKEN = "hashed-token-value-1";
const EMAIL_OTP = "email-otp-value-1";
const ACTION_LINK = "https://abc.supabase.co/auth/v1/verify?token=action-link-value-1";
const EXPIRES_AT = 1797364800; // 2026-12-15T20:00:00Z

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

// Spec: agent-os/specs/2026-12-26-2030-integration-safety
describe("Supabase session minter: time limit", () => {
  afterEach(() => vi.restoreAllMocks());

  it("given Supabase Auth never answers, when a session is minted, then the call stops after 10 seconds and throws the same 503 as when Auth is down", async () => {
    // The real limit is 10 seconds: the spy checks the number and ends the wait at once.
    const timeout = vi
      .spyOn(AbortSignal, "timeout")
      .mockImplementation(() => AbortSignal.abort(new DOMException("too slow", "TimeoutError")));
    const neverAnswers = ((_url: unknown, init?: RequestInit) =>
      new Promise((_resolve, reject) => {
        if (init?.signal?.aborted) reject(init.signal.reason);
      })) as typeof globalThis.fetch;
    const minter = createSupabaseSessionMinter({
      url: URL,
      secretKey: SECRET_KEY,
      fetch: neverAnswers,
      db: fakeDb({ email: PLACEHOLDER }),
      logger: captureLogger().logger,
      errorReporter: createFakeErrorReporter(),
    });

    await expect(minter.mint(USER)).rejects.toMatchObject({ status: 503 });

    expect(timeout).toHaveBeenCalledWith(10_000);
  }, 1_000);
});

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

// B118 (web stay logged in): refresh and logOut on the session port.
// Spec: agent-os/specs/2026-12-15-0135-web-stay-logged-in
const SESSION = "0193b6a0-7c00-7000-8000-0000000051a1";

const jwtPart = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
/** A token shaped like Supabase's access token: the adapter reads sub and session_id from it. */
const accessTokenOf = (sub: string, sessionId: string) =>
  `${jwtPart({ alg: "ES256", typ: "JWT" })}.${jwtPart({ sub, session_id: sessionId, role: "authenticated" })}.sig`;

/** A Supabase Auth stub that keeps the full url (with the query) of every call. */
function authStub(
  answer: (url: URL, init: RequestInit | undefined) => Response | Promise<Response>,
) {
  const calls: { url: URL; method: string; headers: Headers; body: unknown }[] = [];
  const fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = new globalThis.URL(String(input instanceof Request ? input.url : input));
    calls.push({
      url,
      method: (init?.method ?? "GET").toUpperCase(),
      headers: new Headers(init?.headers),
      body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
    });
    return answer(url, init);
  }) as typeof globalThis.fetch;
  const minter = createSupabaseSessionMinter({
    url: URL,
    secretKey: SECRET_KEY,
    fetch,
    db: fakeDb({ email: PLACEHOLDER }),
    logger: captureLogger().logger,
    errorReporter: createFakeErrorReporter(),
  });
  return { minter, calls };
}

const jsonAnswer = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const refreshAnswer = () =>
  jsonAnswer(200, {
    access_token: accessTokenOf(USER, SESSION),
    refresh_token: "refresh-new",
    expires_at: EXPIRES_AT,
    expires_in: 3600,
    token_type: "bearer",
    user: { id: USER },
  });

const failure = (run: () => Promise<unknown>) =>
  run().then(
    () => null,
    (error: unknown) => error,
  );

describe("Supabase session adapter: refresh (B118)", () => {
  it("given a refresh token, when refresh runs, then it calls the token endpoint with grant_type refresh_token and answers the new session with the user and session id read from the new access token", async () => {
    const { minter, calls } = authStub(() => refreshAnswer());

    const answer = await minter.refresh("refresh-old");

    expect(calls).toHaveLength(1);
    expect(calls[0]?.method).toBe("POST");
    expect(calls[0]?.url.pathname).toBe("/auth/v1/token");
    expect(calls[0]?.url.searchParams.get("grant_type")).toBe("refresh_token");
    expect(calls[0]?.body).toEqual({ refresh_token: "refresh-old" });
    expect(answer).toEqual({
      session: {
        accessToken: accessTokenOf(USER, SESSION),
        refreshToken: "refresh-new",
        expiresAt: new Date(EXPIRES_AT * 1000).toISOString(),
      },
      userId: USER,
      sessionId: SESSION,
    });
  });

  it.each([400, 401, 403, 404, 422])(
    "given the Supabase session adapter, when the token endpoint answers %i for a refresh, then it answers ended",
    async (status) => {
      const { minter } = authStub(() => jsonAnswer(status, { error: "invalid_grant" }));

      const answer = await minter.refresh("refresh-used");

      expect(answer).toBe("ended");
    },
  );

  it.each([429, 500, 502, 503])(
    "given the Supabase session adapter, when the token endpoint answers %i for a refresh, then it throws unavailable (a rate limit is not a dead session)",
    async (status) => {
      const { minter } = authStub(() => jsonAnswer(status, { msg: "down" }));

      const error = await failure(() => minter.refresh("refresh-old"));

      expect(error).toMatchObject({ code: "auth_unavailable", status: 503 });
    },
  );

  it("given the Supabase session adapter, when the network fails for a refresh, then it throws unavailable and the error holds no token", async () => {
    const { minter } = authStub(() => Promise.reject(new TypeError("fetch failed")));

    const error = await failure(() => minter.refresh("refresh-secret-value"));

    expect(error).toMatchObject({ code: "auth_unavailable", status: 503 });
    expect(errorText(error)).not.toContain("refresh-secret-value");
  });
});

describe("Supabase session adapter: logOut (B118)", () => {
  it("given the Supabase session adapter, when logOut(accessToken) runs, then it calls POST /auth/v1/logout?scope=local with that bearer", async () => {
    const access = accessTokenOf(USER, SESSION);
    const { minter, calls } = authStub(() => new Response(null, { status: 204 }));

    await minter.logOut(access);

    expect(calls).toHaveLength(1);
    expect(calls[0]?.method).toBe("POST");
    expect(calls[0]?.url.pathname).toBe("/auth/v1/logout");
    expect(calls[0]?.url.searchParams.get("scope")).toBe("local");
    expect(calls[0]?.headers.get("authorization")).toBe(`Bearer ${access}`);
  });

  it.each([200, 204, 401, 403, 404])(
    "given the Supabase session adapter, when logout answers %i, then logOut answers done",
    async (status) => {
      const { minter } = authStub(() =>
        status === 204 ? new Response(null, { status }) : jsonAnswer(status, {}),
      );

      await expect(minter.logOut(accessTokenOf(USER, SESSION))).resolves.toBeUndefined();
    },
  );

  it.each([
    ["5xx", () => jsonAnswer(503, { msg: "down" })],
    ["a network failure", () => Promise.reject(new TypeError("fetch failed"))],
  ] as const)(
    "given the Supabase session adapter, when logout gets %s, then logOut throws unavailable",
    async (_case, answer) => {
      const { minter } = authStub(answer);

      const error = await failure(() => minter.logOut(accessTokenOf(USER, SESSION)));

      expect(error).toMatchObject({ code: "auth_unavailable", status: 503 });
    },
  );
});

describe("Fake session port: refresh and logOut (B118)", () => {
  it("given a session minted by the fake, when its refresh token is used, then it answers a new token pair for the same user and session, and the old token is used up", async () => {
    const fake = createFakeSessionMinter();
    const first = await fake.mint(USER);
    const sessionId = fake.sessionOf(first.accessToken)?.sessionId;

    const rotated = await fake.refresh(first.refreshToken);
    const again = await fake.refresh(first.refreshToken);

    expect(rotated).toMatchObject({ userId: USER, sessionId });
    expect(rotated).not.toBe("ended");
    if (rotated === "ended") return;
    expect(rotated.session.refreshToken).not.toBe(first.refreshToken);
    expect(fake.sessionOf(rotated.session.accessToken)).toEqual({ userId: USER, sessionId });
    expect(again).toBe("ended");
  });

  it("given an unknown refresh token, when the fake refreshes it, then it answers ended", async () => {
    const fake = createFakeSessionMinter();

    const answer = await fake.refresh("never-issued");

    expect(answer).toBe("ended");
  });

  it("given the fake session port, when logOut runs for one session, then that session's tokens stop refreshing and the person's other sessions still refresh", async () => {
    const fake = createFakeSessionMinter();
    const phone = await fake.mint(USER);
    const web = await fake.mint(USER);
    expect(fake.sessionOf(phone.accessToken)?.sessionId).not.toBe(
      fake.sessionOf(web.accessToken)?.sessionId,
    );

    await fake.logOut(web.accessToken);

    expect(await fake.refresh(web.refreshToken)).toBe("ended");
    expect(await fake.refresh(phone.refreshToken)).toMatchObject({ userId: USER });
  });

  it("given an access token of a session already ended, when the fake logs it out again, then it answers done", async () => {
    const fake = createFakeSessionMinter();
    const session = await fake.mint(USER);
    await fake.logOut(session.accessToken);

    await expect(fake.logOut(session.accessToken)).resolves.toBeUndefined();
  });
});

// B150 (SMS login hardening): mint says on its error whether the session may already exist.
// Spec: agent-os/specs/2026-12-15-1626-sms-login-hardening
const mayExistOf = (error: unknown) => (error as { sessionMayExist?: unknown }).sessionMayExist;

describe("Session minter marks the issue point (B150)", () => {
  it("given Supabase fails at get_user, the placeholder check or generate_link, when mint runs, then it throws auth_unavailable without sessionMayExist", async () => {
    const getUserFails = build({
      [`GET /auth/v1/admin/users/${USER}`]: { status: 503, body: { msg: "down" } },
      "POST /auth/v1/admin/generate_link": linkAnswer,
      "POST /auth/v1/verify": verifyAnswer,
    });
    const placeholderFails = build({
      [`GET /auth/v1/admin/users/${USER}`]: userAnswer("ann@example.com"),
      "POST /auth/v1/admin/generate_link": linkAnswer,
      "POST /auth/v1/verify": verifyAnswer,
    });
    const linkFails = build({
      [`GET /auth/v1/admin/users/${USER}`]: userAnswer(PLACEHOLDER),
      "POST /auth/v1/admin/generate_link": { status: 500, body: { msg: "down" } },
      "POST /auth/v1/verify": verifyAnswer,
    });

    const errors = await Promise.all(
      [getUserFails, placeholderFails, linkFails].map((side) =>
        failure(() => side.minter.mint(USER)),
      ),
    );

    for (const error of errors) {
      expect(error).toMatchObject({ code: "auth_unavailable", status: 503 });
      expect(mayExistOf(error)).toBeUndefined();
    }
  });

  it("given the verify request throws, answers non-2xx or answers a bad body, when mint runs, then it throws auth_unavailable with sessionMayExist: true, and no token value is in the error", async () => {
    const before = {
      [`GET /auth/v1/admin/users/${USER}`]: userAnswer(PLACEHOLDER),
      "POST /auth/v1/admin/generate_link": linkAnswer,
    };
    const verifyThrows = build({
      ...before,
      "POST /auth/v1/verify": () => {
        throw new TypeError(`fetch failed ${HASHED_TOKEN}`);
      },
    });
    const verifyNon2xx = build({
      ...before,
      "POST /auth/v1/verify": {
        status: 502,
        body: { msg: "bad gateway", access_token: "access-1", refresh_token: "refresh-1" },
      },
    });
    const verifyBadBody = build({
      ...before,
      "POST /auth/v1/verify": {
        status: 200,
        body: { access_token: "access-1", refresh_token: "refresh-1", expires_at: "soon" },
      },
    });

    const errors = await Promise.all(
      [verifyThrows, verifyNon2xx, verifyBadBody].map((side) =>
        failure(() => side.minter.mint(USER)),
      ),
    );

    const leaks = [HASHED_TOKEN, EMAIL_OTP, ACTION_LINK, "access-1", "refresh-1", SECRET_KEY];
    for (const error of errors) {
      expect(error).toMatchObject({ code: "auth_unavailable", status: 503 });
      expect(mayExistOf(error)).toBe(true);
      for (const leak of leaks) expect(errorText(error)).not.toContain(leak);
    }
  });

  it("given the unavailable minter, when mint runs, then it throws without sessionMayExist", async () => {
    const unavailable = createSessionMinter(
      { SUPABASE_URL: undefined, SUPABASE_SECRET_KEY: undefined },
      {
        db: fakeDb({ email: PLACEHOLDER }),
        logger: captureLogger().logger,
        errorReporter: createFakeErrorReporter(),
      },
    );

    const error = await failure(() => unavailable.mint(USER));

    expect(error).toMatchObject({ code: "auth_unavailable", status: 503 });
    expect(mayExistOf(error)).toBeUndefined();
  });
});

describe("sessionMayExist fails closed (B150)", () => {
  it("given a plain Error after the issue request, when it is marked, then it becomes auth_unavailable with sessionMayExist: true and keeps the cause", () => {
    const cause = new TypeError("boom");

    const marked = sessionMayExist(cause);

    expect(marked).toMatchObject({ code: "auth_unavailable", status: 503 });
    expect(mayExistOf(marked)).toBe(true);
    expect((marked as Error).cause).toBe(cause);
  });
});

// B132 acceptance (spec 2026-12-15-0510-login-without-sms, "Sign up"). The API keeps the login
// email and the password hash in identity.user_logins; Supabase only ever sees the placeholder.
describe("Supabase session minter: ensureEmailUser (B132)", () => {
  it("Given sign up, when `auth.users` is read, then the user has only the placeholder email, no phone and no password hash", async () => {
    const { minter, calls, db } = build({
      "POST /auth/v1/admin/users": (call) => ({
        status: 200,
        body: { id: USER, email: call.body?.email, phone: "" },
      }),
    });

    const userId = await minter.ensureEmailUser();

    const creates = calls.filter((call) => call.method === "POST" && call.path.endsWith("/users"));
    const email = String(creates[0]?.body?.email);
    expect(userId).toBe(USER);
    expect(creates).toHaveLength(1);
    expect(email).toMatch(/^[0-9a-f-]{36}@login\.invalid$/);
    expect(Object.keys(creates[0]?.body ?? {}).sort()).toEqual(["email", "email_confirm"]);
    expect(creates[0]?.body).toEqual({ email, email_confirm: true });
    expect(
      db.calls.some(
        (call) => call.text.includes("identity.save_login_email") && call.params.includes(email),
      ),
    ).toBe(true);
  });
});

// B132 review: a sign up that made a Supabase user but saved no account deletes it again.
describe("Session minter: removeUser (B132)", () => {
  it("Given the Supabase adapter, when removeUser runs, then it calls DELETE /auth/v1/admin/users/<id>", async () => {
    const { minter, calls } = build({
      [`DELETE /auth/v1/admin/users/${USER}`]: { status: 200, body: {} },
    });

    await minter.removeUser(USER);

    expect(calls.map((call) => `${call.method} ${call.path}`)).toEqual([
      `DELETE /auth/v1/admin/users/${USER}`,
    ]);
  });

  it("Given the user is already gone (404), when removeUser runs, then it is done", async () => {
    const { minter } = build({
      [`DELETE /auth/v1/admin/users/${USER}`]: { status: 404, body: { msg: "User not found" } },
    });

    await expect(minter.removeUser(USER)).resolves.toBeUndefined();
  });

  it("Given Supabase answers 500, when removeUser runs, then it throws unavailable", async () => {
    const { minter } = build({
      [`DELETE /auth/v1/admin/users/${USER}`]: { status: 500, body: {} },
    });

    const error = await minter.removeUser(USER).then(
      () => null,
      (failed: unknown) => failed,
    );

    expect((error as { code?: string } | null)?.code).toBe("auth_unavailable");
  });

  it("Given the fake, when removeUser runs, then the user is gone and its sessions stop refreshing", async () => {
    const fake = createFakeSessionMinter();
    const userId = await fake.ensureEmailUser();
    const session = await fake.mint(userId);

    await fake.removeUser(userId);

    expect(fake.users).toEqual([]);
    expect(await fake.refresh(session.refreshToken)).toBe("ended");
  });
});
