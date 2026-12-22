// The API's /auth/web-session routes and Supabase Auth as one model, for `stubBrowser({ servers })`
// (B394, B396, spec agent-os/specs/2026-12-22-2004-web-session-order). Never shipped.
// - A cookie jar by name, shared by every tab: the last write to a name wins
// - A server works a call when it is asked and its Set-Cookie lands with its answer, so a held
//   answer writes its cookie late, as in a browser
// - Sessions that can die, refresh tokens that work once
// The cookie rules are the API's own (web-sessions.routes.test.ts proves them there). The planted
// and unreadable cookies are left out: no page can write one.
import type { BusinessActions, PhoneE164 } from "@jovi/shared";

const HOUR = 60 * 60 * 1000;
const COOKIE = "__Host-jovi_web_session.";

/** Someone with an account. Log in by code picks them by phone. */
export interface Owner {
  userId: string;
  phone: PhoneE164;
  businesses: BusinessActions;
}

interface Session {
  id: string;
  owner: Owner;
  /** The cookie's "ends at": log in + 30 days. Two log ins never share one. */
  endsAt: number;
  remembered: boolean;
  ended: boolean;
}

export type ServerRoute =
  | "start"
  | "refresh"
  | "log-out"
  | "supabase refresh"
  | "supabase log out"
  | "supabase other";
/**
 * What goes wrong from now on. A status: refused before any work. "network": never got there.
 * "lost": worked, its cookies land, but the page gets no answer. "after rotation": the token was
 * rotated, then Supabase went down: 503 with the new token in the cookie.
 */
export type ServerFailure = number | "network" | "lost" | "after rotation";

interface ServerCall {
  route: ServerRoute;
  body: Record<string, unknown> | undefined;
  /** The bearer's session and token; undefined when none was sent. */
  sessionId: string | undefined;
  token: string | undefined;
}
interface Answer {
  status: number;
  body?: unknown;
  /** Cookies by name; null clears one. */
  cookies?: Map<string, string | null>;
}

const base64Url = (value: unknown) =>
  btoa(JSON.stringify(value)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const claimsOf = (token: string) => {
  const part = (token.split(".")[1] ?? "").replace(/-/g, "+").replace(/_/g, "/");
  return JSON.parse(atob(part)) as { sub: string; session_id: string; jti: number; exp: number };
};
const refused = (status: number, code: string): Answer => ({
  status,
  body: { error: { code, message: "No" } },
});
const supabaseRefused = (status: number, code: string): Answer => ({
  status,
  body: { code: status, error_code: code, msg: "No" },
});

function routeOf(url: string): ServerRoute | undefined {
  const { pathname, search } = new URL(url, "https://owner.example.com");
  if (pathname === "/auth/web-session") return "start";
  if (pathname === "/auth/web-session/refresh") return "refresh";
  if (pathname === "/auth/web-session/log-out") return "log-out";
  if (pathname === "/auth/v1/logout") return "supabase log out";
  if (pathname === "/auth/v1/token" && search.includes("refresh_token")) return "supabase refresh";
  return pathname.startsWith("/auth/v1/") ? "supabase other" : undefined;
}

/** `code` is the SMS code Supabase takes from anyone in `owners`. */
export function createSessionServers(owners: Owner[], code: string) {
  const jar = new Map<string, string>();
  const sessions = new Map<string, Session>();
  const tokens = new Map<string, { session: Session; used: boolean }>();
  const calls: ServerCall[] = [];
  const failures = new Map<ServerRoute, ServerFailure>();
  const holds = new Map<ServerRoute, Promise<void>[]>();
  /** Access tokens of a person up to this number are refused, with this status. */
  const refusedByApi = new Map<string, number>();
  const refusedBySupabase = new Map<string, { upTo: number; status: number }>();
  let issued = 0;
  let lastLogIn = 0;
  let clockSkewMs = 0;

  const issue = (session: Session) => {
    issued += 1;
    const now = Date.now() + clockSkewMs;
    const refreshToken = `refresh-token-${issued}`;
    tokens.set(refreshToken, { session, used: false });
    const claims = {
      sub: session.owner.userId,
      session_id: session.id,
      jti: issued,
      iat: Math.floor(now / 1000),
      exp: Math.floor((now + HOUR) / 1000),
      businesses: session.owner.businesses,
    };
    return {
      accessToken: `${base64Url({ alg: "ES256", typ: "JWT" })}.${base64Url(claims)}.sig`,
      refreshToken,
      expiresAt: new Date(now + HOUR).toISOString(),
    };
  };
  const newSession = (owner: Owner) => {
    lastLogIn = Math.max(Date.now(), lastLogIn + 1);
    const id = `0193b6a0-7c00-7000-8000-${String(sessions.size + 1).padStart(12, "0")}`;
    const endsAt = lastLogIn + 30 * 24 * HOUR;
    const session: Session = { id, owner, endsAt, remembered: false, ended: false };
    sessions.set(id, session);
    return session;
  };
  /** Uses the token up. A token sent twice ends its session, as Supabase does. */
  const rotate = (token: string) => {
    const found = tokens.get(token);
    if (!found) return null;
    if (found.used) found.session.ended = true;
    found.used = true;
    return found.session.ended ? null : { session: found.session, ...issue(found.session) };
  };

  const cookieFor = (session: Session, token: string) =>
    [`${COOKIE}${session.id}`, `${session.endsAt}.${session.owner.userId}.${token}`] as const;
  /** The request's cookies, the newest log in first. */
  const sentCookies = () =>
    [...jar]
      .map(([name, value]) => {
        const [endsAt = "", userId = "", ...token] = value.split(".");
        return { name, endsAt: Number(endsAt), userId, token: token.join(".") };
      })
      .sort((a, b) => b.endsAt - a.endsAt);
  type Sent = ReturnType<typeof sentCookies>[number];
  const endAll = (sent: Sent[], cookies: Map<string, string | null>) => {
    for (const { name, token } of sent) {
      const rotated = rotate(token);
      if (rotated) rotated.session.ended = true;
      cookies.set(name, null);
    }
    return cookies;
  };
  const access = ({ accessToken, expiresAt }: ReturnType<typeof issue>) => ({
    accessToken,
    expiresAt,
  });

  const start = (call: ServerCall): Answer => {
    const session = sessions.get(call.sessionId ?? "");
    const rotated = rotate(String(call.body?.refreshToken));
    if (!session || rotated?.session !== session) return refused(422, "session_invalid");
    session.remembered = true;
    const older = sentCookies().filter(({ endsAt }) => endsAt < session.endsAt);
    const cookies = endAll(older, new Map([cookieFor(session, rotated.refreshToken)]));
    return { status: 200, body: access(rotated), cookies };
  };
  const refresh = (_call: ServerCall, failure: ServerFailure | undefined): Answer => {
    const [newest, ...older] = sentCookies();
    if (!newest) return refused(422, "session_invalid");
    const rotated = rotate(newest.token);
    if (!rotated) {
      const cookies = endAll(older, new Map([[newest.name, null]]));
      return { ...refused(422, "session_invalid"), cookies };
    }
    const cookies = endAll(older, new Map([cookieFor(rotated.session, rotated.refreshToken)]));
    if (failure === "after rotation") return { ...refused(503, "database_busy"), cookies };
    return { status: 200, body: access(rotated), cookies };
  };
  const logOut = (call: ServerCall, failure: ServerFailure | undefined): Answer => {
    const userId = call.body?.userId;
    if (typeof userId !== "string") return refused(400, "validation_failed");
    const sent = sentCookies();
    const at = sent.findIndex((cookie) => cookie.userId === userId);
    if (at < 0) return { status: 204 };
    const rotated = failure === "after rotation" ? rotate(sent[at]?.token ?? "") : null;
    if (!rotated) return { status: 204, cookies: endAll(sent.slice(at), new Map()) };
    const cookies = endAll(sent.slice(at + 1), new Map());
    cookies.set(...cookieFor(rotated.session, rotated.refreshToken));
    return { ...refused(503, "auth_unavailable"), cookies };
  };

  const supabaseUser = (owner: Owner) => ({
    id: owner.userId,
    aud: "authenticated",
    role: "authenticated",
    phone: owner.phone.slice(1),
    app_metadata: {},
    user_metadata: {},
    created_at: "2026-12-14T10:00:00Z",
  });
  const supabaseSession = (session: Session, pair: ReturnType<typeof issue>): Answer => ({
    status: 200,
    body: {
      access_token: pair.accessToken,
      token_type: "bearer",
      expires_in: HOUR / 1000,
      expires_at: Math.floor(Date.parse(pair.expiresAt) / 1000),
      refresh_token: pair.refreshToken,
      user: supabaseUser(session.owner),
    },
  });
  const supabaseRefresh = (call: ServerCall): Answer => {
    const rotated = rotate(String(call.body?.refresh_token));
    return rotated
      ? supabaseSession(rotated.session, rotated)
      : supabaseRefused(400, "refresh_token_not_found");
  };
  const supabaseLogOut = (call: ServerCall): Answer => {
    const session = sessions.get(call.sessionId ?? "");
    if (!session || !call.token) return supabaseRefused(401, "no_authorization");
    const { sub, jti, exp } = claimsOf(call.token);
    const refusal = refusedBySupabase.get(sub);
    if (refusal && jti <= refusal.upTo) return supabaseRefused(refusal.status, "bad_jwt");
    if (exp * 1000 <= Date.now() + clockSkewMs) return supabaseRefused(403, "bad_jwt");
    if (session.ended) return supabaseRefused(403, "session_not_found");
    session.ended = true;
    return { status: 204 };
  };
  const supabaseOther = (call: ServerCall): Answer => {
    if (call.sessionId && !call.body) {
      const session = sessions.get(call.sessionId);
      return session
        ? { status: 200, body: supabaseUser(session.owner) }
        : supabaseRefused(403, "session_not_found");
    }
    const owner = owners.find(({ phone }) => phone === call.body?.phone);
    if (!owner || call.body?.token !== code) return supabaseRefused(403, "otp_expired");
    const session = newSession(owner);
    return supabaseSession(session, issue(session));
  };
  const work = {
    start,
    refresh,
    "log-out": logOut,
    "supabase refresh": supabaseRefresh,
    "supabase log out": supabaseLogOut,
    "supabase other": supabaseOther,
  } satisfies Record<ServerRoute, (call: ServerCall, failure?: ServerFailure) => Answer>;

  const landCookies = (cookies: Map<string, string | null> | undefined) => {
    for (const [name, value] of cookies ?? []) {
      if (value === null) jar.delete(name);
      else jar.set(name, value);
    }
  };

  async function answerCall(route: ServerRoute, init: RequestInit | undefined) {
    const bearer = new Headers(init?.headers).get("authorization")?.slice(7);
    // Supabase calls with no person carry the publishable key.
    const token = bearer?.includes(".") ? bearer : undefined;
    const call: ServerCall = {
      route,
      body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
      sessionId: token ? claimsOf(token).session_id : undefined,
      token,
    };
    calls.push(call);
    const failure = failures.get(route);
    const isDown = failure === "network" || typeof failure === "number";
    const answer: Answer | null = isDown ? null : work[route](call, failure);
    await holds.get(route)?.shift();
    landCookies(answer?.cookies);
    if (typeof failure === "number") return toResponse(refused(failure, "failed"));
    if (!answer || failure === "lost") throw new TypeError("fetch failed");
    return toResponse(answer);
  }
  const toResponse = ({ status, body }: Answer) =>
    new Response(body === undefined ? null : JSON.stringify(body), {
      status,
      headers: { "content-type": "application/json" },
    });

  return {
    /** An answer for `fetch`, or undefined when the call is for someone else. */
    answer(url: string, init: RequestInit | undefined): Promise<Response> | undefined {
      const route = routeOf(url);
      return route && answerCall(route, init);
    },
    /** The API's answer to a call with this bearer: 401 once refused. */
    apiStatus(token: string | null): number {
      if (!token) return 401;
      const { sub, jti } = claimsOf(token);
      return jti <= (refusedByApi.get(sub) ?? 0) ? 401 : 200;
    },
    /** A log in through the API's password route: the tokens the page adopts. */
    logIn: (owner: Owner) => issue(newSession(owner)),
    /** The next call to this route is worked, but its answer waits until the function runs. */
    hold(route: ServerRoute): () => void {
      let release: () => void = () => undefined;
      const wait = new Promise<void>((resolve) => {
        release = resolve;
      });
      holds.set(route, [...(holds.get(route) ?? []), wait]);
      return () => release();
    },
    /** From now on; "none" mends it. */
    fail(route: ServerRoute, failure: ServerFailure | "none") {
      if (failure === "none") failures.delete(route);
      else failures.set(route, failure);
    },
    /** Every session this person has now dies. */
    kill(owner: Owner) {
      for (const session of sessions.values()) {
        if (session.owner === owner) session.ended = true;
      }
    },
    /** The API answers 401 to every token this person has now. */
    refuseAtApi: (owner: Owner) => void refusedByApi.set(owner.userId, issued),
    /** Supabase's log out refuses every token this person has now: the device's clock is slow. */
    refuseAtSupabase: (owner: Owner, status: 401 | 403) =>
      void refusedBySupabase.set(owner.userId, { upTo: issued, status }),
    /** The servers' clock against the device's. */
    setClockSkew(ms: number) {
      clockSkewMs = ms;
    },
    calls: (route: ServerRoute) => calls.filter((call) => call.route === route),
    ownerOf: (sessionId: string | undefined) => sessions.get(sessionId ?? "")?.owner,
    /** This person's sessions that still work, as ids. */
    alive: (owner: Owner) =>
      [...sessions.values()].filter((one) => one.owner === owner && !one.ended).map(({ id }) => id),
  };
}

export type SessionServers = ReturnType<typeof createSessionServers>;
