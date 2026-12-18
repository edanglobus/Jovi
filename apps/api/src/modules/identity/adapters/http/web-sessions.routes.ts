// HTTP side of the remembered web session (B118, spec 2026-12-15-0135-web-stay-logged-in). Public,
// outside /v1. The refresh token lives only in the HttpOnly `__Host-` cookie; it and the bearer
// never go in a log line, error or answer body.
import {
  endWebSession as endWebSessionRoute,
  refreshWebSession as refreshWebSessionRoute,
  startWebSession as startWebSessionRoute,
  WEB_SESSION_HEADER,
  type WebAccess,
} from "@jovi/shared";
import type { Context, Hono, MiddlewareHandler } from "hono";
import { getCookie, setCookie } from "hono/cookie";
import { AppError, rateLimited } from "../../../../platform/errors";
import {
  type AppEnv,
  addressForLimits,
  clientIp,
  mountRoute,
  type TokenVerifier,
} from "../../../../platform/http";
import { limiter, type RateLimits } from "../../../../platform/rate-limit";
import type { CookieChange, WebSessionResult, WebSessions } from "../../application/web-sessions";

export interface WebSessionRouteDeps {
  webSessions: WebSessions;
  verifyToken: TokenVerifier;
  trustedProxyCount: number;
  /** Shared by every API instance (B178). */
  rateLimits: RateLimits;
}

/** With the "host" prefix the name is `__Host-jovi_web_session`: Secure, Path=/, no Domain. */
const COOKIE = "jovi_web_session";
const LIMIT = { name: "web_session_per_ip", limit: 30, windowMs: 10 * 60 * 1000 };

const sessionInvalid = () =>
  new AppError({ kind: "unprocessable", code: "session_invalid", message: "Log in again" });

function writeCookie(c: Context<AppEnv>, change: CookieChange) {
  const [token, maxAge] = change === "clear" ? ["", 0] : [change.token, change.maxAgeSeconds];
  setCookie(c, COOKIE, token, {
    prefix: "host",
    httpOnly: true,
    secure: true,
    sameSite: "Strict",
    path: "/",
    maxAge,
  });
}

/** Sets or clears the cookie as the use case says, then throws on anything but success. */
function answer(c: Context<AppEnv>, result: WebSessionResult) {
  if (result.cookie) writeCookie(c, result.cookie);
  if (result.kind === "failed") throw result.error;
  if (result.kind === "ended") throw sessionInvalid();
}

/** Start and refresh: the access token for memory, never the refresh token. */
function access(c: Context<AppEnv>, result: WebSessionResult): WebAccess {
  answer(c, result);
  if (result.kind !== "signed_in") throw sessionInvalid();
  return result.access;
}

/** The bearer's person and session; any bad or missing bearer is 422 (keys down stays 503). */
async function readBearer(c: Context<AppEnv>, verifyToken: TokenVerifier) {
  const match = /^Bearer\s+(\S+)$/i.exec(c.req.header("authorization") ?? "");
  if (!match?.[1]) throw sessionInvalid();
  try {
    return await verifyToken(match[1]);
  } catch (error) {
    if (error instanceof AppError && error.kind === "unavailable") throw error;
    throw sessionInvalid();
  }
}

export function mountWebSessionRoutes(app: Hono<AppEnv>, deps: WebSessionRouteDeps) {
  const perAddress = limiter(deps.rateLimits, LIMIT);

  // Header, then limit, then (start only) the body, before any route reads input.
  const guard: MiddlewareHandler<AppEnv> = async (c, next) => {
    if (c.req.header(WEB_SESSION_HEADER) !== "1") {
      throw new AppError({
        kind: "forbidden",
        code: "web_header_missing",
        message: "This call must come from the Jovi web app",
      });
    }
    if (!(await perAddress.hit(addressForLimits(clientIp(c, deps.trustedProxyCount))))) {
      throw rateLimited("web_session_per_ip");
    }
    if (c.req.path === startWebSessionRoute.path) {
      // The usual 422 for a bad body, without the zod details: they could echo the token.
      const body = await c.req.json().catch(() => undefined);
      if (!startWebSessionRoute.body.safeParse(body).success) throw sessionInvalid();
    }
    await next();
  };
  for (const route of [startWebSessionRoute, refreshWebSessionRoute, endWebSessionRoute]) {
    app.use(route.path, guard);
  }

  mountRoute(app, startWebSessionRoute, async ({ body, c }) => {
    const caller = await readBearer(c, deps.verifyToken);
    return access(c, await deps.webSessions.start(caller, body.refreshToken));
  });

  mountRoute(app, refreshWebSessionRoute, async ({ c }) => {
    return access(c, await deps.webSessions.refresh(getCookie(c, COOKIE, "host")));
  });

  mountRoute(app, endWebSessionRoute, async ({ c }) => {
    answer(c, await deps.webSessions.logOut(getCookie(c, COOKIE, "host")));
  });
}
