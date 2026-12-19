// B118 acceptance: web "Stay logged in for 30 days" routes, through createApp().request() with the
// fake session port, a fake database for the two definer functions and a fixed clock.
// Spec: agent-os/specs/2026-12-15-0135-web-stay-logged-in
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
const COOKIE = "__Host-jovi_web_session";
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
  const port = { refreshDown: false, logOutDown: false };
  const refreshCalls: string[] = [];
  const logOutCalls: string[] = [];
  const realRefresh = fake.refresh.bind(fake);
  const realLogOut = fake.logOut.bind(fake);
  fake.refresh = async (token) => {
    order.push("refresh");
    refreshCalls.push(token);
    if (port.refreshDown) throw authDown();
    return realRefresh(token);
  };
  fake.logOut = async (token) => {
    order.push("logOut");
    logOutCalls.push(token);
    if (port.logOutDown) throw authDown();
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
    if (options.inDb !== false) {
      sessions.set(sessionId, {
        userId,
        createdAt: Date.now() - (options.daysAgo ?? 0) * DAY,
        notAfter: null,
      });
    }
    return { ...minted, sessionId };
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

  const start = (
    access: string | null,
    refreshToken: unknown,
    options: { header?: boolean; ip?: string; rawBody?: string } = {},
  ) =>
    post(
      "/auth/web-session",
      {
        ...json,
        ...(options.header === false ? {} : webHeader),
        ...(access === null ? {} : { authorization: `Bearer ${access}` }),
        ...(options.ip ? { "x-forwarded-for": options.ip } : {}),
      },
      options.rawBody ?? JSON.stringify({ refreshToken }),
    );
  const withCookie = (
    path: string,
    token: string | null,
    options: { header?: boolean; ip?: string } = {},
  ) =>
    post(path, {
      ...(options.header === false ? {} : webHeader),
      ...(token === null ? {} : { cookie: `${COOKIE}=${token}` }),
      ...(options.ip ? { "x-forwarded-for": options.ip } : {}),
    });
  const refresh = (token: string | null, options?: { header?: boolean; ip?: string }) =>
    withCookie("/auth/web-session/refresh", token, options);
  const logOut = (token: string | null, options?: { header?: boolean; ip?: string }) =>
    withCookie("/auth/web-session/log-out", token, options);

  /** Start a remembered session made `daysAgo` days before now; answers its cookie token. */
  const remembered = async (daysAgo = 0) => {
    const session = await logIn({ daysAgo });
    const response = await start(session.accessToken, session.refreshToken);
    const cookie = cookieOf(response);
    if (response.status !== 200 || !cookie) throw new Error(`start answered ${response.status}`);
    return { ...session, cookie: cookie.value };
  };

  return {
    app,
    fake,
    realRefresh,
    order,
    refreshCalls,
    logOutCalls,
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
  };
}

interface SetCookie {
  name: string;
  value: string;
  attributes: Record<string, string | true>;
}

/** The one Set-Cookie header of an answer, parsed; undefined when none. */
function cookieOf(response: Response): SetCookie | undefined {
  const all = response.headers.getSetCookie();
  if (all.length > 1) throw new Error(`more than one Set-Cookie: ${all.length}`);
  const header = all[0];
  if (!header) return undefined;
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

const errorOf = async (response: Response) => ((await response.json()) as ApiError).error;
const maxAge = (cookie: SetCookie | undefined) => Number(cookie?.attributes["max-age"]);
const isCleared = (cookie: SetCookie | undefined) =>
  cookie?.name === COOKIE && cookie.attributes.path === "/" && maxAge(cookie) === 0;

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

  it("Given a fresh refresh token, when start answers, then Set-Cookie is __Host-jovi_web_session=<the new token> with HttpOnly, Secure, SameSite=Strict, Path=/, no Domain and Max-Age equal to the seconds until not_after; a cleared cookie uses the same name and Path=/ with Max-Age=0", async () => {
    const { logIn, start, refresh, realRefresh } = setup();
    const session = await logIn();

    const response = await start(session.accessToken, session.refreshToken);
    const cookie = cookieOf(response);
    const cleared = cookieOf(await refresh("not-a-live-token"));

    expect(cookie?.name).toBe(COOKIE);
    expect(cookie?.value).not.toBe(session.refreshToken);
    expect(cookie?.attributes.httponly).toBe(true);
    expect(cookie?.attributes.secure).toBe(true);
    expect(String(cookie?.attributes.samesite).toLowerCase()).toBe("strict");
    expect(cookie?.attributes.path).toBe("/");
    expect(cookie?.attributes).not.toHaveProperty("domain");
    expect(maxAge(cookie)).toBe((30 * DAY) / SECOND);
    expect(cleared?.name).toBe(COOKIE);
    expect(cleared?.attributes.path).toBe("/");
    expect(maxAge(cleared)).toBe(0);
    expect(cleared?.attributes).not.toHaveProperty("domain");
    // The cookie holds the rotated token: it is the one that now works.
    const rotated = await realRefresh(cookie?.value ?? "");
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

      const response =
        route === "start"
          ? await start(session.accessToken, session.refreshToken, { header: false })
          : route === "refresh"
            ? await refresh(session.refreshToken, { header: false })
            : await logOut(session.refreshToken, { header: false });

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
      const cookie = cookieOf(response);
      if (cookie?.value) secrets.push(cookie.value);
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
    const cookie = cookieOf(started)?.value ?? "";
    const refreshed = keep(await t.refresh(cookie));
    secrets.push(((await refreshed.json()) as { accessToken: string }).accessToken);
    t.dbState.endsAtBusy = true;
    const busyAnswer = keep(await t.refresh(cookieOf(refreshed)?.value ?? ""));
    t.dbState.endsAtBusy = false;
    const tabOnly = await t.logIn();
    secrets.push(tabOnly.accessToken, tabOnly.refreshToken);
    t.port.logOutDown = true;
    keep(await t.refresh(tabOnly.refreshToken));
    // Log out: Auth down after rotation, then done.
    const failedLogOut = keep(await t.logOut(cookieOf(busyAnswer)?.value ?? ""));
    t.port.logOutDown = false;
    keep(await t.logOut(cookieOf(failedLogOut)?.value ?? ""));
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
      expect(text).not.toMatch(/__Host-jovi_web_session=/);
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
    expect(cookie?.name).toBe(COOKIE);
    expect(cookie?.value).toBeTruthy();
    expect(cookie?.value).not.toBe(session.cookie);
    expect(cookie?.attributes.httponly).toBe(true);
  });

  it("Given a cookie token that was already used (the port answers ended), when refresh runs, then it answers 422 session_invalid and the cookie is cleared (Max-Age=0)", async () => {
    const { remembered, refresh } = setup();
    const session = await remembered();
    await refresh(session.cookie);

    const reused = await refresh(session.cookie);

    expect(reused.status).toBe(422);
    expect((await errorOf(reused)).code).toBe("session_invalid");
    expect(isCleared(cookieOf(reused))).toBe(true);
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
    expect(cookie?.name).toBe(COOKIE);
    expect(cookie?.value).not.toBe(session.cookie);
    expect(maxAge(cookie)).toBe(3600);
    expect(await realRefresh(cookie?.value ?? "")).toMatchObject({ sessionId: session.sessionId });
  });

  it("Given log out rotated the token and the port's logOut fails (auth down), when log out answers, then it is 503 auth_unavailable and Set-Cookie holds the new token with Max-Age 3600", async () => {
    const { remembered, logOut, port, realRefresh } = setup();
    const session = await remembered();
    port.logOutDown = true;

    const response = await logOut(session.cookie);

    expect(response.status).toBe(503);
    expect((await errorOf(response)).code).toBe("auth_unavailable");
    const cookie = cookieOf(response);
    expect(cookie?.name).toBe(COOKIE);
    expect(cookie?.value).not.toBe(session.cookie);
    expect(maxAge(cookie)).toBe(3600);
    expect(await realRefresh(cookie?.value ?? "")).toMatchObject({ sessionId: session.sessionId });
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
      expect(await t.realRefresh(session.cookie)).not.toBe("ended");
    },
  );

  it("Given refresh must end a session (never remembered or past) and the port's logOut fails, then it still clears the cookie and answers 422, and logs the failure without a token", async () => {
    const { logIn, refresh, port, lines, logOutCalls } = setup();
    const tabOnly = await logIn();
    port.logOutDown = true;

    const response = await refresh(tabOnly.refreshToken);

    expect(response.status).toBe(422);
    expect((await errorOf(response)).code).toBe("session_invalid");
    expect(isCleared(cookieOf(response))).toBe(true);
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
    expect(isCleared(cookieOf(response))).toBe(true);
    expect(logOutCalls).toHaveLength(1);
    expect(logOutCalls[0]).not.toBe(session.accessToken);
    expect(fake.sessionOf(logOutCalls[0] ?? "")?.sessionId).toBe(session.sessionId);
  });

  it("Given a session that was never remembered (web_session_ends_at null: a tab session's token in the cookie), when refresh runs, then it answers 422 session_invalid, ends that session through the port's logOut and clears the cookie; other sessions of the person stay", async () => {
    const { logIn, refresh, logOutCalls, fake, realRefresh } = setup();
    const tabOnly = await logIn();
    const phone = await logIn();

    const response = await refresh(tabOnly.refreshToken);

    expect(response.status).toBe(422);
    expect((await errorOf(response)).code).toBe("session_invalid");
    expect(isCleared(cookieOf(response))).toBe(true);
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
    refreshCalls.length = 0;

    const response = await logOut(session.cookie);

    expect(response.status).toBe(204);
    expect(isCleared(cookieOf(response))).toBe(true);
    expect(refreshCalls).toEqual([session.cookie]);
    expect(logOutCalls).toHaveLength(1);
    expect(logOutCalls[0]).not.toBe(session.accessToken);
    expect(fake.sessionOf(logOutCalls[0] ?? "")?.sessionId).toBe(session.sessionId);
    expect(await realRefresh(session.cookie)).toBe("ended");
  });

  it("Given a logged out session, when its old cookie token is sent to refresh, then it answers 422 session_invalid", async () => {
    const { remembered, logOut, refresh } = setup();
    const session = await remembered();
    await logOut(session.cookie);

    const response = await refresh(session.cookie);

    expect(response.status).toBe(422);
    expect((await errorOf(response)).code).toBe("session_invalid");
  });

  it.each(["no cookie", "an already ended session"] as const)(
    "Given %s, when log out runs, then it answers 204 and clears the cookie",
    async (kind) => {
      const { remembered, logOut, fake } = setup();
      const session = await remembered();
      if (kind === "an already ended session") await fake.logOut(session.accessToken);

      const response = await logOut(kind === "no cookie" ? null : session.cookie);

      expect(response.status).toBe(204);
      expect(isCleared(cookieOf(response))).toBe(true);
    },
  );

  it("Given Supabase Auth is down, when log out runs, then it answers 503 auth_unavailable and keeps the cookie", async () => {
    const { remembered, logOut, port, realRefresh } = setup();
    const session = await remembered();
    port.refreshDown = true;

    const response = await logOut(session.cookie);

    expect(response.status).toBe(503);
    expect((await errorOf(response)).code).toBe("auth_unavailable");
    expect(cookieOf(response)).toBeUndefined();
    expect(await realRefresh(session.cookie)).not.toBe("ended");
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
    expect(isCleared(cookieOf(response))).toBe(true);
  });
});
