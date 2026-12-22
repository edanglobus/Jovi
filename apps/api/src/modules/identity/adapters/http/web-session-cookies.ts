// A cookie per remembered session (B394, B396, spec 2026-12-22-2004-web-session-order):
// `__Host-jovi_web_session.<session id>` = `<ends at, ms>.<user id>.<refresh token>`. The session is
// in the name, so a late answer writes only its own cookie, never the next person's.
import type { Context } from "hono";
import { getCookie, setCookie } from "hono/cookie";
import type { AppEnv } from "../../../../platform/http";
import type { CookieChange, RememberedCookie } from "../../application/web-sessions";

/** Before B394 one cookie had this bare name. Never used, only cleared when seen. */
const NAME = "__Host-jovi_web_session";
/** Lower case only, as we write it. Hono also reads names that `setCookie` refuses (a 500). */
const SESSION_ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const VALUE = /^(\d{1,15})\.([^.]+)\.(.+)$/;
/** 30 days, and 5 minutes for the clocks of the API and the database. */
const LONGEST_MS = (30 * 24 * 60 + 5) * 60 * 1000;

function parse(sessionId: string, value: string): RememberedCookie | null {
  const [, endsAt, userId, token] = VALUE.exec(value) ?? [];
  if (!endsAt || !userId || !token) return null;
  // A planted cookie must not win as the newest log in.
  if (Number(endsAt) > Date.now() + LONGEST_MS) return null;
  return { sessionId, userId, endsAt: Number(endsAt), token };
}

function write(c: Context<AppEnv>, name: string, value: string, maxAge: number) {
  setCookie(c, name, value, {
    httpOnly: true,
    secure: true,
    sameSite: "Strict",
    path: "/",
    maxAge,
  });
}

/** The request's remembered sessions, and how to write the answer's cookies. */
export function webSessionCookies(c: Context<AppEnv>) {
  const cookies: RememberedCookie[] = [];
  const unreadable = new Set<string>();
  for (const [name, value] of Object.entries(getCookie(c))) {
    if (name === NAME) unreadable.add(name);
    if (!name.startsWith(`${NAME}.`)) continue;
    const sessionId = name.slice(NAME.length + 1);
    if (!SESSION_ID.test(sessionId)) continue;
    const cookie = parse(sessionId, value);
    if (cookie) cookies.push(cookie);
    else unreadable.add(name);
  }
  return {
    cookies,
    /** Writes the changes, and clears what can't be read. */
    save(changes: CookieChange[]) {
      for (const { sessionId, keep } of changes) {
        const name = `${NAME}.${sessionId}`;
        unreadable.delete(name);
        if (keep) {
          write(c, name, `${keep.endsAt}.${keep.userId}.${keep.token}`, keep.maxAgeSeconds);
        } else write(c, name, "", 0);
      }
      for (const name of unreadable) write(c, name, "", 0);
    },
  };
}
