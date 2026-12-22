// B118 acceptance: web "Stay logged in for 30 days" routes, through createApp().request() with the
// fake session port, a fake database for the two definer functions and a fixed clock.
// Spec: agent-os/specs/2026-12-15-0135-web-stay-logged-in
// B394, B396: a cookie per session (`<name>.<session id>` = `<ends at, ms>.<user id>.<token>`), log
// out names its person. Spec: agent-os/specs/2026-12-22-2004-web-session-order
import type { ApiError } from "@jovi/shared";
import postgres from "postgres";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type AppDeps, createApp } from "../../../../app";
import { createFakeSessionMinter } from "../../../../integrations/auth-session";
import { createFakeDb } from "../../../../platform/db";
import { AppError } from "../../../../platform/errors";
import type { Caller } from "../../../../platform/http";
import type { LogFields, Logger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";
import { createMemoryRateLimits } from "../../../../platform/rate-limit";

const NOW = Date.parse("2026-12-15T15:00:00Z");
const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const USER = "0193b6a0-7c00-7000-8000-0000000052a1";
const OTHER_USER = "0193b6a0-7c00-7000-8000-0000000052a2";
const IP = "1.2.3.4";
const OTHER_IP = "5.6.7.8";
/** The name before B394. With a dot and the session id it is one session's cookie. */
const OLD_COOKIE = "__Host-jovi_web_session";
const cookieName = (sessionId: string) => `${OLD_COOKIE}.${sessionId}`;
/** A well-formed bearer whose token has no session_id claim. */
const NO_SESSION_CLAIM = "access-without-session-id";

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

/** Postgres error codes the db mapper turns into 503 database_busy. */
const busy = () =>
  new postgres.PostgresError({
    code: "57014",
    message: "canceling statement due to statement timeout",
  });

const authDown = () =>
  new AppError({ kind: "unavailable", code: "auth_unavailable", message: "Auth is down" });

/** A cookie as the browser holds it. `token` is the refresh token inside its value. */
interface Held {
  name: string;
  value: string;
  token: string;
}
interface CookieOf {
  sessionId: string;
  userId?: string;
  endsAt?: number;
  token: string;
}
/** Any session's cookie, real or planted. */
const held = ({ sessionId, userId = USER, endsAt = NOW + 30 * DAY, token }: CookieOf): Held => ({
  name: cookieName(sessionId),
  value: `${endsAt}.${userId}.${token}`,
  token,
});
const NOT_LIVE = held({
  sessionId: "0193b6a0-7c00-7000-8000-0000000000ff",
  token: "not-a-live-token",
});

interface CallOptions {
  header?: boolean;
  ip?: string;
}
interface LogOutOptions extends CallOptions {
  /** Whose log out it is. Default USER. */
  userId?: string;
  /** Sent as is in place of `{ userId }`; null sends no body. */
  rawBody?: string | null;
}

function setup(deps: Partial<AppDeps> = {}) {
  const { logger, lines } = captureLogger();
  const errorReporter = createFakeErrorReporter();
  const fake = createFakeSessionMinter({ logger });
  const order: string[] = [];
  /** auth.sessions as the two definer functions see it: owner, created_at and not_after. */
  const sessions = new Map<
    string,
    { userId: string; createdAt: number; notAfter: number | null }
  >();
  const dbState = { rememberBusy: false, endsAtBusy: false };
  const remember = (sessionId: string, userId: string) => {
    order.push("remember");
    if (dbState.rememberBusy) throw busy();
    const row = sessions.get(sessionId);
    if (!row || row.userId !== userId) return [{ answer: null }];
    const cap = row.createdAt + 30 * DAY;
    row.notAfter = row.notAfter === null ? cap : Math.min(row.notAfter, cap);
    return [{ answer: new Date(row.notAfter) }];
  };
  const endsAt = (sessionId: string, userId: string) => {
    order.push("ends_at");
    if (dbState.endsAtBusy) throw busy();
    const row = sessions.get(sessionId);
    // Like the function: another user's session id answers null.
    const notAfter = row && row.userId === userId ? row.notAfter : null;
    return [{ answer: notAfter === null ? null : new Date(notAfter) }];
  };
  const db = createFakeDb((text, params) => {
    if (text.includes("remember_web_session"))
      return remember(String(params[0]), String(params[1]));
    if (text.includes("web_session_ends_at")) return endsAt(String(params[0]), String(params[1]));
    return [];
  });

  // The port as the app sees it; spies record calls and can make Supabase Auth go down.
  const port = {
    refreshDown: false,
    logOutDown: false,
    /** Session ids whose refresh or log out alone can't reach Supabase Auth. */
    refreshDownFor: new Set<string>(),
    logOutDownFor: new Set<string>(),
  };
  /** Which session each token the port saw was for; "unknown" for one it never made. */
  const refreshed: string[] = [];
  const loggedOut: string[] = [];
  const tokenSession = new Map<string, string>();
  const refreshCalls: string[] = [];
  const logOutCalls: string[] = [];
  const realRefresh = fake.refresh.bind(fake);
  const realLogOut = fake.logOut.bind(fake);
  fake.refresh = async (token) => {
    order.push("refresh");
    refreshCalls.push(token);
    const sessionId = tokenSession.get(token) ?? "unknown";
    refreshed.push(sessionId);
    if (port.refreshDown || port.refreshDownFor.has(sessionId)) throw authDown();
    const rotated = await realRefresh(token);
    if (rotated !== "ended") tokenSession.set(rotated.session.refreshToken, rotated.sessionId);
    return rotated;
  };
  fake.logOut = async (token) => {
    order.push("logOut");
    logOutCalls.push(token);
    const sessionId = fake.sessionOf(token)?.sessionId ?? "unknown";
    loggedOut.push(sessionId);
    if (port.logOutDown || port.logOutDownFor.has(sessionId)) throw authDown();
    return realLogOut(token);
  };

  const verifyToken = async (token: string): Promise<Caller> => {
    if (token === NO_SESSION_CLAIM) return { userId: USER, businesses: {} };
    const found = fake.sessionOf(token);
    if (!found) {
      throw new AppError({ kind: "unauthorized", code: "token_invalid", message: "Sign in" });
    }
    return { userId: found.userId, businesses: {}, sessionId: found.sessionId };
  };

  const app = createApp({
    logger,
    errorReporter,
    verifyToken,
    db,
    sessionMinter: fake,
    trustedProxyCount: 1,
    limitsHmacSecret: "test-limits-hmac-secret-0123456789abcdef",
    ...deps,
  });

  const realMint = fake.mint.bind(fake);
  /** A fresh log in made `daysAgo` days before now: access token, refresh token, session id. */
  const logIn = async (options: { daysAgo?: number; userId?: string; inDb?: boolean } = {}) => {
    const userId = options.userId ?? USER;
    const minted = await realMint(userId);
    const sessionId = fake.sessionOf(minted.accessToken)?.sessionId ?? "missing";
    tokenSession.set(minted.refreshToken, sessionId);
    if (options.inDb !== false) {
      sessions.set(sessionId, {
        userId,
        createdAt: Date.now() - (options.daysAgo ?? 0) * DAY,
        notAfter: null,
      });
    }
    return { ...minted, sessionId, userId };
  };
  type Headers = Record<string, string>;
  const post = (path: string, headers: Headers, body?: string) =>
    app.request(path, {
      method: "POST",
      headers: { "x-forwarded-for": IP, ...headers },
      ...(body === undefined ? {} : { body }),
    });
  const webHeader = { "x-jovi-web": "1" };
  const json = { "content-type": "application/json" };

  /** The Cookie header, in this order. */
  const cookieHeader = (cookies: Held[]): Headers =>
    cookies.length === 0
      ? {}
      : { cookie: cookies.map(({ name, value }) => `${name}=${value}`).join("; ") };
  const optional = (options: CallOptions): Headers => ({
    ...(options.header === false ? {} : webHeader),
    ...(options.ip ? { "x-forwarded-for": options.ip } : {}),
  });

  const start = (
    access: string | null,
    refreshToken: unknown,
    options: CallOptions & { rawBody?: string; cookies?: Held[] } = {},
  ) =>
    post(
      "/auth/web-session",
      {
        ...json,
        ...optional(options),
        ...cookieHeader(options.cookies ?? []),
        ...(access === null ? {} : { authorization: `Bearer ${access}` }),
      },
      options.rawBody ?? JSON.stringify({ refreshToken }),
    );
  const refresh = (cookies: Held | Held[] | null, options: CallOptions = {}) =>
    post("/auth/web-session/refresh", {
      ...optional(options),
      ...cookieHeader([cookies ?? []].flat()),
    });
  const logOut = (cookies: Held | Held[] | null, options: LogOutOptions = {}) => {
    const { userId = USER, rawBody = JSON.stringify({ userId }) } = options;
    return post(
      "/auth/web-session/log-out",
      { ...json, ...optional(options), ...cookieHeader([cookies ?? []].flat()) },
      rawBody ?? undefined,
    );
  };

  /**
   * A remembered session logged in `daysAgo` days before now, as `start` leaves it, with its
   * cookie. The calls it needs are not in the recorded ones.
   */
  const remembered = async (daysAgo = 0, userId = USER) => {
    const session = await logIn({ daysAgo, userId });
    const response = await start(session.accessToken, session.refreshToken);
    const cookie = cookieOf(response);
    if (response.status !== 200 || !cookie) throw new Error(`start answered ${response.status}`);
    for (const calls of [order, refreshCalls, logOutCalls, refreshed, loggedOut]) calls.length = 0;
    return { ...session, cookie: heldFrom(cookie) };
  };
  /** True when the session is gone at Supabase Auth. Uses its token up: ask last. */
  const isEnded = async (cookie: Held) => (await realRefresh(cookie.token)) === "ended";

  return {
    app,
    fake,
    realRefresh,
    order,
    refreshCalls,
    logOutCalls,
    refreshed,
    loggedOut,
    port,
    dbState,
    sessions,
    lines,
    errorReporter,
    logIn,
    start,
    refresh,
    logOut,
    remembered,
    isEnded,
  };
}

interface SetCookie {
  name: string;
  value: string;
  attributes: Record<string, string | true>;
}

function parseSetCookie(header: string): SetCookie {
  const [pair = "", ...parts] = header.split(";").map((part) => part.trim());
  const at = pair.indexOf("=");
  const attributes: Record<string, string | true> = {};
  for (const part of parts) {
    const eq = part.indexOf("=");
    if (eq === -1) attributes[part.toLowerCase()] = true;
    else attributes[part.slice(0, eq).toLowerCase()] = part.slice(eq + 1);
  }
  return { name: pair.slice(0, at), value: pair.slice(at + 1), attributes };
}

/** Every Set-Cookie of an answer by name; the same name twice fails the test. */
function cookiesOf(response: Response): Map<string, SetCookie> {
  const all = response.headers.getSetCookie().map(parseSetCookie);
  const byName = new Map(all.map((cookie) => [cookie.name, cookie]));
  if (byName.size !== all.length) throw new Error("the same cookie is set twice");
  return byName;
}

/** The one Set-Cookie header of an answer, parsed; undefined when none. */
function cookieOf(response: Response): SetCookie | undefined {
  const all = [...cookiesOf(response).values()];
  if (all.length > 1) throw new Error(`more than one Set-Cookie: ${all.length}`);
  return all[0];
}

/** The refresh token in a cookie value: all after the second dot. */
const tokenIn = (cookie: SetCookie | undefined) =>
  (cookie?.value ?? "").split(".").slice(2).join(".");
const heldFrom = (cookie: SetCookie | undefined): Held => ({
  name: cookie?.name ?? "",
  value: cookie?.value ?? "",
  token: tokenIn(cookie),
});

const errorOf = async (response: Response) => ((await response.json()) as ApiError).error;
const maxAge = (cookie: SetCookie | undefined) => Number(cookie?.attributes["max-age"]);
const isClear = (cookie: SetCookie | undefined) =>
  cookie?.value === "" && cookie.attributes.path === "/" && maxAge(cookie) === 0;
/** That this one session's cookie is cleared. */
const isCleared = (cookie: SetCookie | undefined, { sessionId }: { sessionId: string }) =>
  cookie?.name === cookieName(sessionId) && isClear(cookie);
/** The names an answer clears, sorted. */
const clearedNames = (response: Response) =>
  [...cookiesOf(response).values()]
    .filter(isClear)
    .map(({ name }) => name)
    .sort();
const namesOf = (...cookies: Held[]) => cookies.map(({ name }) => name).sort();

/** Everything an error can show: message, cause, stack and its own fields. */
function errorText(error: unknown): string {
  if (!(error instanceof Error)) return JSON.stringify(error) ?? String(error);
  const cause = (error as { cause?: unknown }).cause;
  return [error.message, error.stack, JSON.stringify(error), cause ? errorText(cause) : ""].join(
    "\n",
  );
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("POST /auth/web-session: start", () => {
  it("Given a fresh access and refresh token of one session, when POST /auth/web-session runs, then it answers 200 { accessToken, expiresAt } with no refresh token in the body, and the port rotated the token (the sent one is now used)", async () => {
    const { logIn, start, realRefresh } = setup();
    const session = await logIn();

    const response = await start(session.accessToken, session.refreshToken);

    expect(response.status).toBe(200);
    const body = (await response.json()) as Record<string, unknown>;
    expect(Object.keys(body).sort()).toEqual(["accessToken", "expiresAt"]);
    expect(JSON.stringify(body)).not.toContain(session.refreshToken);
    const cookie = cookieOf(response);
    expect(JSON.stringify(body)).not.toContain(cookie?.value ?? "no cookie");
    expect(await realRefresh(session.refreshToken)).toBe("ended");
  });

  it("Given a fresh refresh token, when start answers, then Set-Cookie is __Host-jovi_web_session.<session id> with the new token and HttpOnly, Secure, SameSite=Strict, Path=/, no Domain and Max-Age equal to the seconds until not_after; a cleared cookie uses the same name and Path=/ with Max-Age=0", async () => {
    const { logIn, start, refresh, realRefresh } = setup();
    const session = await logIn();

    const response = await start(session.accessToken, session.refreshToken);
    const cookie = cookieOf(response);
    const cleared = cookieOf(await refresh(NOT_LIVE));

    expect(cookie?.name).toBe(cookieName(session.sessionId));
    expect(tokenIn(cookie)).not.toBe(session.refreshToken);
    expect(cookie?.attributes.httponly).toBe(true);
    expect(cookie?.attributes.secure).toBe(true);
    expect(String(cookie?.attributes.samesite).toLowerCase()).toBe("strict");
    expect(cookie?.attributes.path).toBe("/");
    expect(cookie?.attributes).not.toHaveProperty("domain");
    expect(maxAge(cookie)).toBe((30 * DAY) / SECOND);
    expect(cleared?.name).toBe(NOT_LIVE.name);
    expect(cleared?.attributes.path).toBe("/");
    expect(maxAge(cleared)).toBe(0);
    expect(cleared?.attributes).not.toHaveProperty("domain");
    // The cookie holds the rotated token: it is the one that now works.
    const rotated = await realRefresh(tokenIn(cookie));
    expect(rotated).toMatchObject({ sessionId: session.sessionId });
  });

  it("Given a session logged in 10 days ago, when start runs, then not_after is log in + 30 days and Max-Age is 20 days", async () => {
    const { logIn, start, sessions } = setup();
    const session = await logIn({ daysAgo: 10 });

    const response = await start(session.accessToken, session.refreshToken);

    expect(response.status).toBe(200);
    expect(sessions.get(session.sessionId)?.notAfter).toBe(NOW - 10 * DAY + 30 * DAY);
    expect(maxAge(cookieOf(response))).toBe((20 * DAY) / SECOND);
  });

  it("Given start runs, then remember_web_session is called before the port's refresh (call order recorded by the fakes)", async () => {
    const { logIn, start, order } = setup();
    const session = await logIn();

    await start(session.accessToken, session.refreshToken);

    expect(order.indexOf("remember")).toBeGreaterThanOrEqual(0);
    expect(order.indexOf("remember")).toBeLessThan(order.indexOf("refresh"));
  });

  it.each([
    ["no bearer", null],
    ["a bad bearer", "not-a-real-access-token"],
    ["a bearer without a session_id claim", NO_SESSION_CLAIM],
  ])(
    "Given %s, when start runs, then it answers 422 session_invalid, the port's refresh is never called and the body token still works in the fake",
    async (_case, bearer) => {
      const { logIn, start, refreshCalls, realRefresh } = setup();
      const session = await logIn();

      const response = await start(bearer, session.refreshToken);

      expect(response.status).toBe(422);
      expect((await errorOf(response)).code).toBe("session_invalid");
      expect(cookieOf(response)).toBeUndefined();
      expect(refreshCalls).toEqual([]);
      expect(await realRefresh(session.refreshToken)).not.toBe("ended");
    },
  );

  it("Given remember_web_session answers null (no such session for that user), when start runs, then it answers 422, sets no cookie and the body refresh token is still unused in the fake (the tab-only session keeps working)", async () => {
    const { logIn, start, refreshCalls, realRefresh } = setup();
    const session = await logIn({ inDb: false });

    const response = await start(session.accessToken, session.refreshToken);

    expect(response.status).toBe(422);
    expect((await errorOf(response)).code).toBe("session_invalid");
    expect(cookieOf(response)).toBeUndefined();
    expect(refreshCalls).toEqual([]);
    expect(await realRefresh(session.refreshToken)).not.toBe("ended");
  });

  it("Given the database is busy, when start runs, then it answers 503 database_busy, sets no cookie and the body refresh token is still unused in the fake", async () => {
    const { logIn, start, dbState, refreshCalls, realRefresh } = setup();
    const session = await logIn();
    dbState.rememberBusy = true;

    const response = await start(session.accessToken, session.refreshToken);

    expect(response.status).toBe(503);
    expect((await errorOf(response)).code).toBe("database_busy");
    expect(cookieOf(response)).toBeUndefined();
    expect(refreshCalls).toEqual([]);
    expect(await realRefresh(session.refreshToken)).not.toBe("ended");
  });

  it.each(["unknown", "used", "ended"] as const)(
    "Given an %s refresh token, when start runs, then it answers 422 session_invalid and sets no cookie",
    async (kind) => {
      const { logIn, start, realRefresh, fake } = setup();
      const session = await logIn();
      let token = "never-issued-refresh-token";
      if (kind === "used") {
        token = session.refreshToken;
        await realRefresh(token);
      }
      if (kind === "ended") {
        token = session.refreshToken;
        await fake.logOut(session.accessToken);
      }

      const response = await start(session.accessToken, token);

      expect(response.status).toBe(422);
      expect((await errorOf(response)).code).toBe("session_invalid");
      expect(cookieOf(response)).toBeUndefined();
    },
  );

  it("Given a refresh token of a different session than the bearer's, when start runs, then the rotated session is logged out through the port, it answers 422 and sets no cookie", async () => {
    const { logIn, start, logOutCalls, fake } = setup();
    const bearerSession = await logIn();
    const otherSession = await logIn();

    const response = await start(bearerSession.accessToken, otherSession.refreshToken);

    expect(response.status).toBe(422);
    expect((await errorOf(response)).code).toBe("session_invalid");
    expect(cookieOf(response)).toBeUndefined();
    expect(logOutCalls).toHaveLength(1);
    expect(fake.sessionOf(logOutCalls[0] ?? "")?.sessionId).toBe(otherSession.sessionId);
  });

  it("Given a refresh token of another person's session, when start runs, then the rotated session is logged out, it answers 422 and sets no cookie", async () => {
    const { logIn, start, logOutCalls, fake } = setup();
    const bearerSession = await logIn();
    const strangers = await logIn({ userId: OTHER_USER });

    const response = await start(bearerSession.accessToken, strangers.refreshToken);

    expect(response.status).toBe(422);
    expect(cookieOf(response)).toBeUndefined();
    expect(fake.sessionOf(logOutCalls[0] ?? "")?.userId).toBe(OTHER_USER);
  });

  it("Given Supabase Auth is down, when start runs, then it answers 503 auth_unavailable and sets no cookie", async () => {
    const { logIn, start, port } = setup();
    const session = await logIn();
    port.refreshDown = true;

    const response = await start(session.accessToken, session.refreshToken);

    expect(response.status).toBe(503);
    expect((await errorOf(response)).code).toBe("auth_unavailable");
    expect(cookieOf(response)).toBeUndefined();
  });

  it.each([
    ["empty", JSON.stringify({})],
    ["too long", JSON.stringify({ refreshToken: `echo-me-${"x".repeat(600)}` })],
    ["wrong type", JSON.stringify({ refreshToken: { value: "echo-me-object" } })],
  ])(
    "Given a start body that fails the zod check (%s), when start runs, then it answers 422 and the answer and logs never echo the sent value",
    async (_case, rawBody) => {
      const { logIn, start, lines, errorReporter, refreshCalls } = setup();
      const session = await logIn();

      const response = await start(session.accessToken, null, { rawBody });
      const text = await response.text();

      expect(response.status).toBe(422);
      expect(text).not.toContain("echo-me");
      expect(text).not.toContain("xxxxxxxxxx");
      expect(JSON.stringify(lines)).not.toContain("echo-me");
      expect(errorReporter.captured.map((c) => errorText(c.error)).join("\n")).not.toContain(
        "echo-me",
      );
      expect(cookieOf(response)).toBeUndefined();
      expect(refreshCalls).toEqual([]);
    },
  );
});

describe("web session routes: header, limit and logs", () => {
  it.each(["start", "refresh", "log out"] as const)(
    "Given no x-jovi-web header, when %s runs, then it answers 403 web_header_missing and the port is never called",
    async (route) => {
      const { logIn, start, refresh, logOut, refreshCalls, logOutCalls, order } = setup();
      const session = await logIn();
      const sent = held({ ...session, token: session.refreshToken });

      const response =
        route === "start"
          ? await start(session.accessToken, session.refreshToken, { header: false })
          : route === "refresh"
            ? await refresh(sent, { header: false })
            : await logOut(sent, { header: false });

      expect(response.status).toBe(403);
      expect((await errorOf(response)).code).toBe("web_header_missing");
      expect(refreshCalls).toEqual([]);
      expect(logOutCalls).toEqual([]);
      expect(order).toEqual([]);
    },
  );

  it("Given 30 calls from one address in 10 minutes, when the 31st comes, then it answers 429 rate_limited", async () => {
    const { refresh, logOut, start } = setup();
    for (let i = 0; i < 30; i++) {
      vi.setSystemTime(NOW + i * 19 * SECOND);
      if (i % 3 === 0) await refresh(null);
      else if (i % 3 === 1) await logOut(null);
      else await start(null, "some-refresh-token");
    }
    vi.setSystemTime(NOW + 9 * MINUTE + 59 * SECOND);

    const thirtyFirst = await refresh(null);
    const otherAddress = await refresh(null, { ip: OTHER_IP });

    expect(thirtyFirst.status).toBe(429);
    expect((await errorOf(thirtyFirst)).code).toBe("rate_limited");
    expect(otherAddress.status).toBe(422);
  });

  // B178: spec agent-os/specs/2026-12-15-1948-shared-rate-limits ("Per-route limits move to the shared store").
  it("Given the web session limit (30 per address in 10 minutes), when it runs on the shared store, then its route tests pass unchanged (two API instances share one count)", async () => {
    const rateLimits = createMemoryRateLimits({ now: () => Date.now() });
    const first = setup({ rateLimits });
    const second = setup({ rateLimits });
    for (let i = 0; i < 15; i++) expect((await first.refresh(null)).status).not.toBe(429);
    for (let i = 0; i < 15; i++) expect((await second.refresh(null)).status).not.toBe(429);

    const thirtyFirst = await first.refresh(null);

    expect(thirtyFirst.status).toBe(429);
    expect((await errorOf(thirtyFirst)).code).toBe("rate_limited");
  });

  it("Given any answer or error of the three routes, when the log lines and error reports are read, then no refresh or access token is in them, and no Cookie, Set-Cookie or Authorization header value is logged", async () => {
    const t = setup();
    const secrets: string[] = [];
    const keep = (response: Response) => {
      for (const header of response.headers.getSetCookie()) secrets.push(header);
      for (const cookie of cookiesOf(response).values()) {
        if (cookie.value) secrets.push(cookie.value, tokenIn(cookie));
      }
      return response;
    };
    // Start: success, bad bearer, database busy, Auth down, other session.
    const ok = await t.logIn();
    secrets.push(ok.accessToken, ok.refreshToken);
    const started = keep(await t.start(ok.accessToken, ok.refreshToken));
    const startBody = (await started.json()) as { accessToken: string };
    secrets.push(startBody.accessToken);
    const bad = await t.logIn();
    secrets.push(bad.accessToken, bad.refreshToken);
    keep(await t.start("bad-bearer-value", bad.refreshToken));
    t.dbState.rememberBusy = true;
    keep(await t.start(bad.accessToken, bad.refreshToken));
    t.dbState.rememberBusy = false;
    t.port.refreshDown = true;
    keep(await t.start(bad.accessToken, bad.refreshToken));
    t.port.refreshDown = false;
    const other = await t.logIn();
    secrets.push(other.accessToken, other.refreshToken);
    keep(await t.start(bad.accessToken, other.refreshToken));
    // Refresh: success, database busy after rotation, never remembered with logOut failing.
    const cookie = heldFrom(cookieOf(started));
    const refreshed = keep(await t.refresh(cookie));
    secrets.push(((await refreshed.json()) as { accessToken: string }).accessToken);
    t.dbState.endsAtBusy = true;
    const busyAnswer = keep(await t.refresh(heldFrom(cookieOf(refreshed))));
    t.dbState.endsAtBusy = false;
    const tabOnly = await t.logIn();
    secrets.push(tabOnly.accessToken, tabOnly.refreshToken);
    t.port.logOutDown = true;
    keep(await t.refresh(held({ ...tabOnly, token: tabOnly.refreshToken })));
    // Log out: Auth down after rotation, then done.
    const failedLogOut = keep(await t.logOut(heldFrom(cookieOf(busyAnswer))));
    t.port.logOutDown = false;
    keep(await t.logOut(heldFrom(cookieOf(failedLogOut))));
    // Refresh with a used token.
    keep(await t.refresh(cookie));
    for (const token of [...t.refreshCalls, ...t.logOutCalls]) secrets.push(token);

    const logged = JSON.stringify(t.lines);
    const reported = t.errorReporter.captured
      .map((c) => `${errorText(c.error)}\n${JSON.stringify(c.context)}`)
      .join("\n");

    expect(secrets.length).toBeGreaterThan(10);
    for (const secret of secrets.filter((s) => s.length > 0)) {
      expect(logged).not.toContain(secret);
      expect(reported).not.toContain(secret);
    }
    for (const text of [logged, reported]) {
      expect(text).not.toMatch(/__Host-jovi_web_session[^\s"]*=/);
      expect(text).not.toMatch(/Bearer\s+\S/i);
      expect(text).not.toMatch(/"(cookie|set-cookie|authorization)"\s*:\s*"[^"]/i);
    }
  });
});

describe("POST /auth/web-session/refresh: rotation and reuse", () => {
  it("Given a remembered session, when POST /auth/web-session/refresh runs, then it answers a new access token and Set-Cookie holds a new refresh token, different from the one sent", async () => {
    const { remembered, refresh, fake } = setup();
    const session = await remembered();

    const response = await refresh(session.cookie);

    expect(response.status).toBe(200);
    const body = (await response.json()) as { accessToken: string; expiresAt: string };
    expect(Object.keys(body).sort()).toEqual(["accessToken", "expiresAt"]);
    expect(fake.sessionOf(body.accessToken)?.sessionId).toBe(session.sessionId);
    const cookie = cookieOf(response);
    expect(cookie?.name).toBe(session.cookie.name);
    expect(tokenIn(cookie)).toBeTruthy();
    expect(tokenIn(cookie)).not.toBe(session.cookie.token);
    expect(cookie?.attributes.httponly).toBe(true);
  });

  it("Given a cookie token that was already used (the port answers ended), when refresh runs, then it answers 422 session_invalid and the cookie is cleared (Max-Age=0)", async () => {
    const { remembered, refresh } = setup();
    const session = await remembered();
    await refresh(session.cookie);

    const reused = await refresh(session.cookie);

    expect(reused.status).toBe(422);
    expect((await errorOf(reused)).code).toBe("session_invalid");
    expect(isCleared(cookieOf(reused), session)).toBe(true);
  });

  it("Given no cookie, when refresh runs, then it answers 422 session_invalid and the port is never called", async () => {
    const { refresh, refreshCalls, logOutCalls } = setup();

    const response = await refresh(null);

    expect(response.status).toBe(422);
    expect((await errorOf(response)).code).toBe("session_invalid");
    expect(refreshCalls).toEqual([]);
    expect(logOutCalls).toEqual([]);
  });
});

describe("once rotated, never drop the token", () => {
  it("Given refresh rotated the token and web_session_ends_at fails (database busy), when refresh answers, then it is 503 database_busy and Set-Cookie holds the new token with Max-Age 3600", async () => {
    const { remembered, refresh, dbState, realRefresh } = setup();
    const session = await remembered();
    dbState.endsAtBusy = true;

    const response = await refresh(session.cookie);

    expect(response.status).toBe(503);
    expect((await errorOf(response)).code).toBe("database_busy");
    const cookie = cookieOf(response);
    expect(cookie?.name).toBe(session.cookie.name);
    expect(tokenIn(cookie)).not.toBe(session.cookie.token);
    expect(maxAge(cookie)).toBe(3600);
    expect(await realRefresh(tokenIn(cookie))).toMatchObject({ sessionId: session.sessionId });
  });

  it("Given log out rotated the token and the port's logOut fails (auth down), when log out answers, then it is 503 auth_unavailable and Set-Cookie holds the new token with Max-Age 3600", async () => {
    const { remembered, logOut, port, realRefresh } = setup();
    const session = await remembered();
    port.logOutDown = true;

    const response = await logOut(session.cookie);

    expect(response.status).toBe(503);
    expect((await errorOf(response)).code).toBe("auth_unavailable");
    const cookie = cookieOf(response);
    expect(cookie?.name).toBe(session.cookie.name);
    expect(tokenIn(cookie)).not.toBe(session.cookie.token);
    expect(maxAge(cookie)).toBe(3600);
    expect(await realRefresh(tokenIn(cookie))).toMatchObject({ sessionId: session.sessionId });
  });

  it.each(["refresh", "log out"] as const)(
    "Given %s where the port's refresh itself fails (auth down), then it answers 503 auth_unavailable and sets no cookie (the old token was not used)",
    async (route) => {
      const t = setup();
      const session = await t.remembered();
      t.port.refreshDown = true;

      const response =
        route === "refresh" ? await t.refresh(session.cookie) : await t.logOut(session.cookie);

      expect(response.status).toBe(503);
      expect((await errorOf(response)).code).toBe("auth_unavailable");
      expect(cookieOf(response)).toBeUndefined();
      expect(await t.realRefresh(session.cookie.token)).not.toBe("ended");
    },
  );

  it("Given refresh must end a session (never remembered or past) and the port's logOut fails, then it still clears the cookie and answers 422, and logs the failure without a token", async () => {
    const { logIn, refresh, port, lines, logOutCalls } = setup();
    const tabOnly = await logIn();
    port.logOutDown = true;

    const response = await refresh(held({ ...tabOnly, token: tabOnly.refreshToken }));

    expect(response.status).toBe(422);
    expect((await errorOf(response)).code).toBe("session_invalid");
    expect(isCleared(cookieOf(response), tabOnly)).toBe(true);
    expect(logOutCalls).toHaveLength(1);
    const failures = lines.filter((line) => line.level === "warn" || line.level === "error");
    expect(failures.length).toBeGreaterThan(0);
    const logged = JSON.stringify(lines);
    expect(logged).not.toContain(tabOnly.refreshToken);
    expect(logged).not.toContain(logOutCalls[0] ?? "no token");
  });
});

describe("30 days hard limit", () => {
  it("Given a remembered session whose not_after is past, when refresh runs, then it answers 422 session_invalid, ends the session (the port's logOut with the new access token) and clears the cookie, even when the port would still refresh it", async () => {
    const { remembered, refresh, logOutCalls, fake } = setup();
    const session = await remembered(0);
    vi.setSystemTime(NOW + 30 * DAY + SECOND);

    const response = await refresh(session.cookie);

    expect(response.status).toBe(422);
    expect((await errorOf(response)).code).toBe("session_invalid");
    expect(isCleared(cookieOf(response), session)).toBe(true);
    expect(logOutCalls).toHaveLength(1);
    expect(logOutCalls[0]).not.toBe(session.accessToken);
    expect(fake.sessionOf(logOutCalls[0] ?? "")?.sessionId).toBe(session.sessionId);
  });

  it("Given a session that was never remembered (web_session_ends_at null: a tab session's token in the cookie), when refresh runs, then it answers 422 session_invalid, ends that session through the port's logOut and clears the cookie; other sessions of the person stay", async () => {
    const { logIn, refresh, logOutCalls, fake, realRefresh } = setup();
    const tabOnly = await logIn();
    const phone = await logIn();

    const response = await refresh(held({ ...tabOnly, token: tabOnly.refreshToken }));

    expect(response.status).toBe(422);
    expect((await errorOf(response)).code).toBe("session_invalid");
    expect(isCleared(cookieOf(response), tabOnly)).toBe(true);
    expect(fake.sessionOf(logOutCalls[0] ?? "")?.sessionId).toBe(tabOnly.sessionId);
    expect(await realRefresh(phone.refreshToken)).toMatchObject({ sessionId: phone.sessionId });
  });

  it("Given a remembered session, when refresh runs on day 29, then Max-Age is the time left to day 30, never 30 days again (no sliding)", async () => {
    const { remembered, refresh, sessions } = setup();
    const session = await remembered(0);
    vi.setSystemTime(NOW + 29 * DAY);

    const response = await refresh(session.cookie);

    expect(response.status).toBe(200);
    expect(maxAge(cookieOf(response))).toBe(DAY / SECOND);
    expect(sessions.get(session.sessionId)?.notAfter).toBe(NOW + 30 * DAY);
  });
});

describe("POST /auth/web-session/log-out: ends it on the server", () => {
  it("Given a remembered session, when POST /auth/web-session/log-out runs, then the port rotates the cookie token once and calls logOut with the new access token for that session, it answers 204 and the cookie is cleared", async () => {
    const { remembered, logOut, refreshCalls, logOutCalls, fake, realRefresh } = setup();
    const session = await remembered();

    const response = await logOut(session.cookie);

    expect(response.status).toBe(204);
    expect(isCleared(cookieOf(response), session)).toBe(true);
    expect(refreshCalls).toEqual([session.cookie.token]);
    expect(logOutCalls).toHaveLength(1);
    expect(logOutCalls[0]).not.toBe(session.accessToken);
    expect(fake.sessionOf(logOutCalls[0] ?? "")?.sessionId).toBe(session.sessionId);
    expect(await realRefresh(session.cookie.token)).toBe("ended");
  });

  it("Given a logged out session, when its old cookie token is sent to refresh, then it answers 422 session_invalid", async () => {
    const { remembered, logOut, refresh } = setup();
    const session = await remembered();
    await logOut(session.cookie);

    const response = await refresh(session.cookie);

    expect(response.status).toBe(422);
    expect((await errorOf(response)).code).toBe("session_invalid");
  });

  it("Given an already ended session, when log out runs, then it answers 204 and clears the cookie", async () => {
    const { remembered, logOut, fake } = setup();
    const session = await remembered();
    await fake.logOut(session.accessToken);

    const response = await logOut(session.cookie);

    expect(response.status).toBe(204);
    expect(isCleared(cookieOf(response), session)).toBe(true);
  });

  it("Given Supabase Auth is down, when log out runs, then it answers 503 auth_unavailable and keeps the cookie", async () => {
    const { remembered, logOut, port, realRefresh } = setup();
    const session = await remembered();
    port.refreshDown = true;

    const response = await logOut(session.cookie);

    expect(response.status).toBe(503);
    expect((await errorOf(response)).code).toBe("auth_unavailable");
    expect(cookieOf(response)).toBeUndefined();
    expect(await realRefresh(session.cookie.token)).not.toBe("ended");
  });
});

describe("disable ends it", () => {
  it("Given a disabled person's cookie, when refresh runs, then it answers 422 session_invalid and clears the cookie (the fake answers ended)", async () => {
    const { remembered, refresh, fake } = setup();
    const session = await remembered();
    // disable_member deletes the person's auth sessions when no other active business is left;
    // the fake models it as that session ending.
    await fake.logOut(session.accessToken);

    const response = await refresh(session.cookie);

    expect(response.status).toBe(422);
    expect((await errorOf(response)).code).toBe("session_invalid");
    expect(isCleared(cookieOf(response), session)).toBe(true);
  });
});

// B394, B396: spec agent-os/specs/2026-12-22-2004-web-session-order (API: a cookie per session)
const ROUTES = ["start", "refresh", "log out"] as const;
type Setup = ReturnType<typeof setup>;

/** Any of the three routes with these cookies; start is a new log in made now. */
async function callWith(t: Setup, route: (typeof ROUTES)[number], cookies: Held[]) {
  if (route === "refresh") return t.refresh(cookies);
  if (route === "log out") return t.logOut(cookies);
  const session = await t.logIn();
  return t.start(session.accessToken, session.refreshToken, { cookies });
}

const accessSession = async (t: Setup, response: Response) =>
  t.fake.sessionOf(((await response.json()) as { accessToken: string }).accessToken)?.sessionId;

describe("a cookie per session: start", () => {
  it("Given a log in, when startWebSession answers, then Set-Cookie is __Host-jovi_web_session.<session id> with the flags and Max-Age of B118, and no other session's cookie is set", async () => {
    const { logIn, start } = setup();
    const session = await logIn({ daysAgo: 1 });

    const response = await start(session.accessToken, session.refreshToken);
    const cookies = [...cookiesOf(response).values()];

    expect(response.status).toBe(200);
    expect(cookies).toHaveLength(1);
    expect(cookies[0]?.name).toBe(`__Host-jovi_web_session.${session.sessionId}`);
    expect(cookies[0]?.value).toBe(`${NOW + 29 * DAY}.${USER}.${tokenIn(cookies[0])}`);
    expect(tokenIn(cookies[0])).toMatch(/^fake-refresh-/);
    expect(cookies[0]?.attributes).toMatchObject({ httponly: true, secure: true, path: "/" });
    expect(String(cookies[0]?.attributes.samesite).toLowerCase()).toBe("strict");
    expect(cookies[0]?.attributes).not.toHaveProperty("domain");
    expect(maxAge(cookies[0])).toBe((29 * DAY) / SECOND);
  });

  it("Given an older remembered cookie in the request, when startWebSession answers 200, then the older session is ended through the port and its cookie cleared; a newer one stays", async () => {
    const t = setup();
    const older = await t.remembered(5, OTHER_USER);
    const newer = await t.remembered(0, OTHER_USER);
    const mine = await t.logIn({ daysAgo: 2 });

    const response = await t.start(mine.accessToken, mine.refreshToken, {
      cookies: [newer.cookie, older.cookie],
    });

    expect(response.status).toBe(200);
    expect([...cookiesOf(response).keys()].sort()).toEqual(
      [cookieName(mine.sessionId), older.cookie.name].sort(),
    );
    expect(clearedNames(response)).toEqual([older.cookie.name]);
    expect(t.loggedOut).toEqual([older.sessionId]);
    expect(await t.isEnded(newer.cookie)).toBe(false);
  });

  it.each(["its refresh", "its log out"])(
    "Given ending an older session fails (%s can't reach Supabase Auth), when startWebSession answers, then it is still 200, the older cookie is cleared and the log line holds no token",
    async (step) => {
      const t = setup();
      const older = await t.remembered(5, OTHER_USER);
      const mine = await t.logIn();
      const down = step === "its refresh" ? t.port.refreshDownFor : t.port.logOutDownFor;
      down.add(older.sessionId);
      t.lines.length = 0;

      const response = await t.start(mine.accessToken, mine.refreshToken, {
        cookies: [older.cookie],
      });

      const logged = JSON.stringify(t.lines);
      expect(response.status).toBe(200);
      expect(clearedNames(response)).toEqual([older.cookie.name]);
      expect(t.lines.some(({ level }) => level === "warn" || level === "error")).toBe(true);
      for (const token of [...t.refreshCalls, ...t.logOutCalls]) {
        expect(logged).not.toContain(token);
      }
    },
  );
});

describe("a cookie per session: refresh uses the newest log in", () => {
  it.each(["newest first", "newest last"])(
    "Given two cookies, when refreshWebSession runs, then only the newest log in is refreshed, whatever their order in the header (%s), and the older session is ended and its cookie cleared",
    async (order) => {
      const t = setup();
      const older = await t.remembered(5);
      const newest = await t.remembered(1, OTHER_USER);
      const cookies = [newest.cookie, older.cookie];

      const response = await t.refresh(order === "newest first" ? cookies : cookies.reverse());

      const set = cookiesOf(response).get(newest.cookie.name);
      expect(response.status).toBe(200);
      expect(await accessSession(t, response)).toBe(newest.sessionId);
      expect(maxAge(set)).toBe((29 * DAY) / SECOND);
      expect(set?.value.startsWith(`${NOW + 29 * DAY}.${OTHER_USER}.`)).toBe(true);
      expect(clearedNames(response)).toEqual([older.cookie.name]);
      expect(t.loggedOut).toEqual([older.sessionId]);
    },
  );

  it("Given two cookies whose newest session is ended, when refreshWebSession runs, then it answers 422 and clears both, and the older one signs no one in", async () => {
    const t = setup();
    const older = await t.remembered(5);
    const newest = await t.remembered(1, OTHER_USER);
    await t.fake.logOut(newest.accessToken);
    t.loggedOut.length = 0;

    const response = await t.refresh([older.cookie, newest.cookie]);

    expect(response.status).toBe(422);
    expect((await errorOf(response)).code).toBe("session_invalid");
    expect(clearedNames(response)).toEqual(namesOf(older.cookie, newest.cookie));
    expect(t.loggedOut).toEqual([older.sessionId]);
    expect(await t.isEnded(older.cookie)).toBe(true);
  });

  it("Given two cookies and Supabase Auth down, when refreshWebSession runs, then it answers 503 and both cookies stay", async () => {
    const t = setup();
    const older = await t.remembered(5);
    const newest = await t.remembered(1);
    t.port.refreshDown = true;

    const response = await t.refresh([older.cookie, newest.cookie]);

    expect(response.status).toBe(503);
    expect((await errorOf(response)).code).toBe("auth_unavailable");
    expect(cookiesOf(response).size).toBe(0);
    // It did look at them: the newest alone was tried.
    expect(t.refreshed).toEqual([newest.sessionId]);
    expect(await t.isEnded(older.cookie)).toBe(false);
    expect(await t.isEnded(newest.cookie)).toBe(false);
  });

  it.each(["refreshWebSession", "endWebSession"])(
    "Given two cookies, when %s fails with 503 after the rotation, then the rotated cookie holds its new token for an hour and the older one is ended and cleared",
    async (route) => {
      const t = setup();
      const older = await t.remembered(5, OTHER_USER);
      const newest = await t.remembered(1);
      const cookies = [older.cookie, newest.cookie];
      t.dbState.endsAtBusy = true;
      t.port.logOutDownFor.add(newest.sessionId);

      const response =
        route === "refreshWebSession" ? await t.refresh(cookies) : await t.logOut(cookies);

      const kept = cookiesOf(response).get(newest.cookie.name);
      expect(response.status).toBe(503);
      expect(maxAge(kept)).toBe(3600);
      expect(tokenIn(kept)).not.toBe(newest.cookie.token);
      expect(clearedNames(response)).toEqual([older.cookie.name]);
      expect(t.loggedOut).toContain(older.sessionId);
      expect(await t.isEnded(heldFrom(kept))).toBe(false);
    },
  );
});

describe("a planted cookie must not win or cost much", () => {
  it.each(ROUTES)(
    "Given a cookie that ends more than 30 days and 5 minutes ahead, when %s runs, then it is cleared with no Supabase call and the newest real one is used",
    async (route) => {
      const t = setup();
      const real = await t.remembered(1);
      const live = await t.logIn();
      const planted = held({
        ...live,
        endsAt: NOW + 30 * DAY + 5 * MINUTE + SECOND,
        token: live.refreshToken,
      });

      const response = await callWith(t, route, [planted, real.cookie]);

      expect(response.status).toBe(route === "log out" ? 204 : 200);
      expect(clearedNames(response)).toContain(planted.name);
      expect(t.refreshed).not.toContain(live.sessionId);
      expect(t.refreshed).toContain(real.sessionId);
      expect(await t.isEnded(planted)).toBe(false);
    },
  );

  it("Given a cookie that ends 30 days and 2 minutes ahead (the database's clock is ahead), when refreshWebSession runs, then it is still read", async () => {
    const t = setup();
    const session = await t.remembered((-2 * MINUTE) / DAY);

    const response = await t.refresh(session.cookie);

    expect(session.cookie.value.startsWith(`${NOW + 30 * DAY + 2 * MINUTE}.`)).toBe(true);
    expect(response.status).toBe(200);
    expect(await accessSession(t, response)).toBe(session.sessionId);
  });

  it("Given a cookie that ends later than web_session_ends_at, when refreshWebSession runs, then that session is ended, it answers 422 and all cookies are cleared", async () => {
    const t = setup();
    const real = await t.remembered(1);
    const liar = await t.remembered(5, OTHER_USER);
    const planted = held({ ...liar, endsAt: NOW + 30 * DAY, token: liar.cookie.token });

    const response = await t.refresh([real.cookie, planted]);

    expect(response.status).toBe(422);
    expect((await errorOf(response)).code).toBe("session_invalid");
    expect(clearedNames(response)).toEqual(namesOf(real.cookie, planted));
    expect(t.loggedOut).toContain(liar.sessionId);
  });

  it.each(ROUTES)(
    "Given 100 cookies with valid names, when %s runs, then at most 5 sessions reach the port, the newest first, and the rest it would end are cleared",
    async (route) => {
      const t = setup();
      const all: Held[] = [];
      const ids: string[] = [];
      for (let i = 1; i <= 100; i++) {
        const session = await t.logIn({ daysAgo: i / 10 });
        const endsAt = NOW - (i / 10) * DAY + 30 * DAY;
        all.push(held({ ...session, endsAt: Math.round(endsAt), token: session.refreshToken }));
        ids.push(session.sessionId);
        const row = t.sessions.get(session.sessionId);
        if (row) row.notAfter = Math.round(endsAt);
      }

      // The oldest first, so header order can't help.
      const response = await callWith(t, route, [...all].reverse());

      const reached = [...new Set(t.refreshed)];
      const own = reached.filter((id) => !ids.includes(id));
      // start's own new session is one of the 5.
      expect(own).toHaveLength(route === "start" ? 1 : 0);
      expect(reached.filter((id) => ids.includes(id)).sort()).toEqual(
        ids.slice(0, route === "start" ? 4 : 5).sort(),
      );
      expect(response.status).toBe(route === "log out" ? 204 : 200);
      expect(clearedNames(response)).toEqual(namesOf(...all.slice(route === "refresh" ? 1 : 0)));
    },
  );

  it.each(ROUTES)(
    "Given a cookie name that does not end in a valid uuid, when %s runs, then it is ignored and the answer is not a 500",
    async (route) => {
      const t = setup();
      const real = await t.remembered(1);
      const ids = [
        "not-a-uuid",
        "",
        real.sessionId.toUpperCase(),
        `${real.sessionId}.more`,
        `${real.sessionId}(1)`,
      ].filter((id) => id !== real.sessionId);
      const odd = ids.map((sessionId) => held({ sessionId, token: "odd-name-token" }));

      const response = await callWith(t, route, [...odd, real.cookie]);

      expect(response.status).toBe(route === "log out" ? 204 : 200);
      expect(cookiesOf(response).has(real.cookie.name)).toBe(true);
      for (const { name } of odd) expect(cookiesOf(response).has(name)).toBe(false);
      expect(t.refreshCalls).not.toContain("odd-name-token");
    },
  );

  it.each(ROUTES)(
    "Given the old __Host-jovi_web_session cookie, when %s runs, then it is cleared and never used",
    async (route) => {
      const t = setup();
      const session = await t.logIn();
      const token = session.refreshToken;
      const old: Held = { name: OLD_COOKIE, value: token, token };

      const response = await callWith(t, route, [old]);

      expect(response.status).toBe({ start: 200, refresh: 422, "log out": 204 }[route]);
      expect(clearedNames(response)).toEqual([OLD_COOKIE]);
      expect(t.refreshCalls).not.toContain(token);
      expect(await t.isEnded(old)).toBe(false);
    },
  );

  it.each([
    ["one word", "garbage"],
    ["no token", `${NOW + DAY}.${USER}`],
    ["an empty token", `${NOW + DAY}.${USER}.`],
    ["an end that is no number", `soon.${USER}.some-token`],
  ])(
    "Given a cookie that can't be read (%s), when a web session route runs, then no one is signed in with it and it is cleared",
    async (_case, value) => {
      const unreadable: Held = { ...NOT_LIVE, value };
      const answers: Record<string, unknown> = {};

      for (const route of ROUTES) {
        const t = setup();
        const response = await callWith(t, route, [unreadable]);
        const calls = t.refreshCalls.length;
        answers[route] = [response.status, clearedNames(response), calls];
      }

      expect(answers).toEqual({
        // Its one call is its own new session's.
        start: [200, [unreadable.name], 1],
        refresh: [422, [unreadable.name], 0],
        "log out": [204, [unreadable.name], 0],
      });
    },
  );

  it.each(["session", "person"])(
    "Given a cookie whose %s is not the one it names, when a web session route runs, then no one is signed in with it and it is cleared",
    async (kind) => {
      const answers: Record<string, unknown> = {};

      for (const route of ["refresh", "log out"] as const) {
        const t = setup();
        const real = await t.remembered(1, kind === "person" ? OTHER_USER : USER);
        const sessionId = kind === "person" ? real.sessionId : NOT_LIVE.name.slice(-36);
        const endsAt = NOW + 29 * DAY;
        const lying = held({ sessionId, endsAt, token: real.cookie.token });
        const response = await callWith(t, route, [lying]);
        answers[route] = [response.status, clearedNames(response), t.loggedOut];
        answers[`${route} expected`] = [
          route === "refresh" ? 422 : 204,
          [lying.name],
          [real.sessionId],
        ];
      }

      expect(answers.refresh).toEqual(answers["refresh expected"]);
      expect(answers["log out"]).toEqual(answers["log out expected"]);
    },
  );
});

describe("log out names its person", () => {
  it("Given cookies of A and a newer one of B, when endWebSession runs for A, then A's session is ended and its cookie cleared, and B's cookie and session are untouched", async () => {
    const t = setup();
    const a = await t.remembered(2);
    const b = await t.remembered(1, OTHER_USER);

    const response = await t.logOut([b.cookie, a.cookie], { userId: USER });

    expect(response.status).toBe(204);
    expect([...cookiesOf(response).keys()]).toEqual([a.cookie.name]);
    expect(clearedNames(response)).toEqual([a.cookie.name]);
    expect(t.loggedOut).toEqual([a.sessionId]);
    expect(t.refreshed).toEqual([a.sessionId]);
    expect(await t.isEnded(b.cookie)).toBe(false);
  });

  it("Given an older cookie of A and one of B, when endWebSession runs for B, then both sessions are ended and both cookies cleared", async () => {
    const t = setup();
    const a = await t.remembered(2);
    const b = await t.remembered(1, OTHER_USER);

    const response = await t.logOut([a.cookie, b.cookie], { userId: OTHER_USER });

    expect(response.status).toBe(204);
    expect(clearedNames(response)).toEqual(namesOf(a.cookie, b.cookie));
    expect([...t.loggedOut].sort()).toEqual([a.sessionId, b.sessionId].sort());
  });

  it.each(["only B's cookie", "none"])(
    "Given %s, when endWebSession runs for A, then it answers 204, sets no cookie and never calls the port",
    async (kind) => {
      const t = setup();
      const b = await t.remembered(1, OTHER_USER);

      const response = await t.logOut(kind === "none" ? null : b.cookie, { userId: USER });

      expect(response.status).toBe(204);
      expect(cookiesOf(response).size).toBe(0);
      expect(t.refreshCalls).toEqual([]);
      expect(t.logOutCalls).toEqual([]);
      expect(await t.isEnded(b.cookie)).toBe(false);
    },
  );

  it("Given Supabase Auth goes down after the rotation, when endWebSession runs for A, then it answers 503 and A's cookie holds the new token for an hour", async () => {
    const t = setup();
    const a = await t.remembered(1);
    t.port.logOutDown = true;

    const response = await t.logOut(a.cookie, { userId: USER });

    const kept = cookieOf(response);
    expect(response.status).toBe(503);
    expect(kept?.name).toBe(cookieName(a.sessionId));
    expect(kept?.value).toBe(`${NOW + 29 * DAY}.${USER}.${tokenIn(kept)}`);
    expect(maxAge(kept)).toBe(3600);
    expect(t.fake.sessionOf(t.logOutCalls[0] ?? "")?.sessionId).toBe(a.sessionId);
    expect(await t.isEnded(heldFrom(kept))).toBe(false);
  });

  it.each([
    ["no body", null],
    ["no `userId`", "{}"],
    ["an empty `userId`", JSON.stringify({ userId: "" })],
    ["a `userId` over 64 characters", JSON.stringify({ userId: "u".repeat(65) })],
  ])(
    "Given endWebSession with %s, when it runs, then it answers 400 and no cookie changes",
    async (_case, rawBody) => {
      const t = setup();
      const a = await t.remembered(1);

      const response = await t.logOut(a.cookie, { rawBody });

      expect(response.status).toBe(400);
      expect((await errorOf(response)).code).toBe("validation_failed");
      expect(cookiesOf(response).size).toBe(0);
      expect(t.refreshCalls).toEqual([]);
    },
  );
});

/** What an answer's Set-Cookie headers hold that no one may read in a log or a body. */
const secretsIn = (response: Response) => [
  ...response.headers.getSetCookie(),
  ...[...cookiesOf(response).values()].flatMap((cookie) => [cookie.value, tokenIn(cookie)]),
];

describe("a cookie per session: permissions", () => {
  it("Given a caller without A's cookie, when they call endWebSession with A's user id, then A's session stays", async () => {
    const t = setup();
    const a = await t.remembered(2);
    const b = await t.remembered(1, OTHER_USER);

    const response = await t.logOut(b.cookie, { userId: a.userId });

    expect(response.status).toBe(204);
    expect(t.loggedOut).toEqual([]);
    expect(await t.isEnded(a.cookie)).toBe(false);
  });

  it("Given any answer of the three routes, when the logs and answer bodies are read, then no refresh token, cookie value or Set-Cookie header is in them", async () => {
    const t = setup();
    const secrets = new Set<string>();
    const bodies: string[] = [];
    const statuses: number[] = [];
    /** Two people's cookies, then one call; keeps what must never show. */
    const run = async (call: (cookies: Held[]) => Response | Promise<Response>) => {
      const a = await t.remembered(5);
      const b = await t.remembered(1, OTHER_USER);
      const response = await call([a.cookie, b.cookie]);
      const sent = [a.cookie, b.cookie].flatMap(({ value, token }) => [value, token]);
      for (const secret of [...sent, ...secretsIn(response), ...t.refreshCalls]) {
        // A cleared cookie is empty.
        if (secret) secrets.add(secret);
      }
      bodies.push(await response.text());
      statuses.push(response.status);
      // The limit is per address and 10 minutes.
      vi.setSystemTime(Date.now() + 10 * MINUTE);
    };

    await run((cookies) => callWith(t, "start", cookies));
    await run((cookies) => t.refresh(cookies));
    await run((cookies) => t.logOut(cookies, { userId: OTHER_USER }));
    await run((cookies) => t.logOut(cookies, { rawBody: "{}" }));
    t.port.logOutDown = true;
    await run((cookies) => t.logOut(cookies, { userId: OTHER_USER }));
    await run((cookies) => callWith(t, "start", cookies));
    t.port.logOutDown = false;
    await run(([a, b]) => t.refresh([a ?? NOT_LIVE, { ...(b ?? NOT_LIVE), value: "garbage" }]));

    const shown = [
      JSON.stringify(t.lines),
      ...t.errorReporter.captured.map((c) => `${errorText(c.error)}${JSON.stringify(c.context)}`),
      ...bodies,
    ].join("\n");
    expect(statuses).toEqual([200, 200, 204, 400, 503, 200, 200]);
    expect(secrets.size).toBeGreaterThan(20);
    for (const secret of secrets) expect(shown).not.toContain(secret);
    expect(shown).not.toMatch(/__Host-jovi_web_session[^\s"]*=/);
  });
});

// Spec: agent-os/specs/2026-12-22-2303-web-session-follow-ups (API: skipped cookies are counted)
describe("skipped cookies are counted (B442)", () => {
  /** This many remembered log ins of USER, the newest first, all from before now. */
  async function olderLogIns(t: Setup, count: number) {
    const all: (Held & { sessionId: string })[] = [];
    for (let i = 1; i <= count; i++) {
      const session = await t.logIn({ daysAgo: i / 10 });
      const endsAt = Math.round(NOW - (i / 10) * DAY + 30 * DAY);
      all.push({
        ...held({ ...session, endsAt, token: session.refreshToken }),
        sessionId: session.sessionId,
      });
      const row = t.sessions.get(session.sessionId);
      if (row) row.notAfter = endsAt;
    }
    t.lines.length = 0;
    return all;
  }
  const skippedLines = (t: Setup) => t.lines.filter(({ fields }) => fields && "skipped" in fields);
  /** start brings its own new session; the other two use the newest cookie. */
  const withFourOlder = (route: (typeof ROUTES)[number]) => (route === "start" ? 4 : 5);
  const SKIPPED = [
    { route: "start", skipped: 96 },
    { route: "refresh", skipped: 95 },
    { route: "log out", skipped: 95 },
  ] as const;

  it.each(SKIPPED)(
    "Given 100 readable cookies of one person, all older than the session in use where the route has one, when $route runs, then one warning says how many were cleared without a log out at Supabase: $skipped",
    async ({ route, skipped }) => {
      const t = setup();
      const all = await olderLogIns(t, 100);

      const response = await callWith(t, route, all);

      expect(response.status).toBe(route === "log out" ? 204 : 200);
      expect(skippedLines(t).map(({ level, fields }) => [level, fields?.skipped])).toEqual([
        ["warn", skipped],
      ]);
    },
  );

  it.each(ROUTES)(
    "Given at most 4 older cookies, when %s runs, then no such warning is logged",
    async (route) => {
      const t = setup();
      const all = await olderLogIns(t, withFourOlder(route));

      const response = await callWith(t, route, all);

      expect(response.status).toBe(route === "log out" ? 204 : 200);
      expect(new Set(t.refreshed).size).toBe(5);
      expect(t.lines.filter(({ level }) => level === "warn")).toEqual([]);
    },
  );

  it.each(ROUTES)(
    "Given 4 older cookies and some that can't be read, when %s runs, then all are cleared and no such warning is logged",
    async (route) => {
      const t = setup();
      const all = await olderLogIns(t, withFourOlder(route));
      const unreadable = [1, 2, 3].map((n) => ({
        ...held({ sessionId: `0193b6a0-7c00-7000-8000-0000000000e${n}`, token: "unread" }),
        value: "garbage",
      }));

      const response = await callWith(t, route, [...unreadable, ...all]);

      const inUse = route === "refresh" ? 1 : 0;
      expect(clearedNames(response)).toEqual(namesOf(...unreadable, ...all.slice(inUse)));
      expect(t.lines.filter(({ level }) => level === "warn")).toEqual([]);
    },
  );

  it.each(SKIPPED)(
    "Given that warning from $route, when it is read, then it holds the count and no user id, session id, token or cookie value",
    async ({ route, skipped }) => {
      const t = setup();
      const all = await olderLogIns(t, 100);

      const response = await callWith(t, route, all);

      const [line] = skippedLines(t);
      const text = JSON.stringify(line);
      const ids = [USER, ...t.sessions.keys(), ...all.map(({ sessionId }) => sessionId)];
      const tokens = [...t.refreshCalls, ...t.logOutCalls, ...all.map(({ token }) => token)];
      const values = [...all.map(({ value }) => value), ...secretsIn(response)];
      expect(line?.fields?.skipped).toBe(skipped);
      for (const secret of [...ids, ...tokens, ...values].filter(Boolean)) {
        expect(text).not.toContain(secret);
      }
    },
  );
});
