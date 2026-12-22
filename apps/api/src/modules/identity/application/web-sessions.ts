// Web "Stay logged in for 30 days" (B118, spec 2026-12-15-0135-web-stay-logged-in). Order
// matters: nothing is used up before a step that can fail without harm, and once a refresh token
// is rotated every path sets the new one in the cookie or ends the session on purpose.
// A cookie per session (B394, B396, spec 2026-12-22-2004-web-session-order): the last log in is the
// browser's one remembered session. Older ones are ended, never fallen back to.
import type { WebAccess } from "@jovi/shared";
import { z } from "zod";
import { AppError } from "../../../platform/errors";
import type { Logger } from "../../../platform/logger";
import type { LoginSessions, WebSessionStore } from "./ports";

/** Cookie life after a failure that follows a rotation: enough for the web's retry. */
export const RETRY_COOKIE_SECONDS = 60 * 60;

/** Sessions one request may touch, so a browser full of planted cookies costs little. */
const MOST_SESSIONS = 5;

/** A session's cookie as sent. All but the token only pick and sort: nothing here is trusted. */
export interface RememberedCookie {
  sessionId: string;
  userId: string;
  /** Log in + 30 days, in ms: a later log in has a later end. */
  endsAt: number;
  token: string;
}

/** What the route does with one session's cookie: keep this in it for this long, or clear it. */
export interface CookieChange {
  sessionId: string;
  keep?: { endsAt: number; userId: string; token: string; maxAgeSeconds: number };
}

/** A cookie not named in `cookies` is left alone. */
export type WebSessionResult = { cookies: CookieChange[] } & (
  | { kind: "signed_in"; access: WebAccess }
  /** 422 session_invalid. */
  | { kind: "ended" }
  | { kind: "logged_out" }
  /** Failed after a token was rotated: set the new cookie, then answer the error. */
  | { kind: "failed"; error: unknown }
);

export interface WebSessionDeps {
  sessions: LoginSessions;
  store: WebSessionStore;
  logger: Logger;
  now: () => number;
}

const uuid = z.uuid();
const ended = (cookies: CookieChange[] = []): WebSessionResult => ({ kind: "ended", cookies });
const clear = ({ sessionId }: { sessionId: string }): CookieChange => ({ sessionId });

/** Whether the session Supabase answered is the one the cookie names. */
const isOf = (cookie: RememberedCookie, answered: { sessionId: string; userId: string }) =>
  cookie.sessionId === answered.sessionId && cookie.userId === answered.userId;

type Age = Pick<RememberedCookie, "endsAt" | "sessionId">;
/** The newest log in first; the session id splits a tie the same way each time. */
const byNewest = (a: Age, b: Age) =>
  b.endsAt - a.endsAt || (a.sessionId < b.sessionId ? 1 : a.sessionId > b.sessionId ? -1 : 0);

export function createWebSessions(deps: WebSessionDeps) {
  const secondsUntil = (at: Date) => Math.floor((at.getTime() - deps.now()) / 1000);

  const logFailure = (error: unknown, reason: string) =>
    deps.logger.warn("web session log out failed", {
      reason,
      code: error instanceof AppError ? error.code : "unknown",
    });

  /** Ends a rotated session nobody will hold; a failure is logged (no token) and swallowed. */
  const endQuietly = async (accessToken: string, reason: string) => {
    try {
      await deps.sessions.logOut(accessToken);
    } catch (error) {
      logFailure(error, reason);
    }
  };

  /**
   * Ends sessions older than the one in use and clears their cookies. Best effort: the newest few
   * reach Supabase Auth, the rest are counted, a failure is only logged, every cookie goes.
   */
  const endOlder = async (older: RememberedCookie[]): Promise<CookieChange[]> => {
    const endOne = async ({ token }: RememberedCookie) => {
      try {
        const rotated = await deps.sessions.refresh(token);
        if (rotated !== "ended") await endQuietly(rotated.session.accessToken, "older_session");
      } catch (error) {
        logFailure(error, "older_session");
      }
    };
    const reached = older.toSorted(byNewest).slice(0, MOST_SESSIONS - 1);
    const skipped = older.length - reached.length;
    if (skipped > 0) deps.logger.warn("older web log ins cleared, not ended", { skipped });
    await Promise.all(reached.map(endOne));
    return older.map(clear);
  };

  /** The rotated token goes back in its cookie for the web's retry. */
  const keepForRetry = (cookie: RememberedCookie, token: string): CookieChange => ({
    sessionId: cookie.sessionId,
    keep: {
      endsAt: cookie.endsAt,
      userId: cookie.userId,
      token,
      maxAgeSeconds: RETRY_COOKIE_SECONDS,
    },
  });

  return {
    /**
     * The bearer's session gets its 30-day cap first, then the body token is rotated. Older
     * remembered sessions in the request end; a newer one stays.
     */
    async start(
      caller: { userId: string; sessionId?: string | undefined },
      refreshToken: string,
      cookies: RememberedCookie[],
    ): Promise<WebSessionResult> {
      const { userId, sessionId } = caller;
      if (!sessionId || !uuid.safeParse(sessionId).success) return ended();
      const notAfter = await deps.store.remember(sessionId, userId);
      if (!notAfter) return ended();
      const rotated = await deps.sessions.refresh(refreshToken);
      if (rotated === "ended") return ended();
      if (rotated.sessionId !== sessionId || rotated.userId !== userId) {
        await endQuietly(rotated.session.accessToken, "start_other_session");
        return ended();
      }
      const maxAgeSeconds = secondsUntil(notAfter);
      if (maxAgeSeconds <= 0) {
        await endQuietly(rotated.session.accessToken, "start_past_cap");
        return ended();
      }
      const { accessToken, expiresAt, refreshToken: token } = rotated.session;
      const own = { sessionId, endsAt: notAfter.getTime() };
      const older = cookies.filter(
        (cookie) => cookie.sessionId !== sessionId && byNewest(own, cookie) < 0,
      );
      return {
        kind: "signed_in",
        access: { accessToken, expiresAt },
        cookies: [
          { sessionId, keep: { endsAt: own.endsAt, userId, token, maxAgeSeconds } },
          ...(await endOlder(older)),
        ],
      };
    },

    /**
     * Rotates the newest log in's token. A session never remembered, past its cap or not the one
     * its cookie names is ended, and then no older one signs anyone in.
     */
    async refresh(cookies: RememberedCookie[]): Promise<WebSessionResult> {
      const [newest, ...older] = cookies.toSorted(byNewest);
      if (!newest) return ended();
      const rotated = await deps.sessions.refresh(newest.token);
      const allEnded = async () => ended([clear(newest), ...(await endOlder(older))]);
      if (rotated === "ended") return allEnded();
      const endAll = async (reason: string) => {
        await endQuietly(rotated.session.accessToken, reason);
        return allEnded();
      };
      const { sessionId, userId } = rotated;
      const { accessToken, expiresAt, refreshToken: token } = rotated.session;
      if (!isOf(newest, rotated)) return endAll("not_the_named_session");
      let notAfter: Date | null;
      try {
        notAfter = await deps.store.endsAt(sessionId, userId);
      } catch (error) {
        const kept = keepForRetry(newest, token);
        return { kind: "failed", error, cookies: [kept, ...(await endOlder(older))] };
      }
      if (!notAfter) return endAll("never_remembered");
      const maxAgeSeconds = secondsUntil(notAfter);
      // A cookie that claims a later end than the database's was planted to win.
      if (maxAgeSeconds <= 0 || newest.endsAt > notAfter.getTime()) return endAll("past_cap");
      const keep = { endsAt: notAfter.getTime(), userId, token, maxAgeSeconds };
      return {
        kind: "signed_in",
        access: { accessToken, expiresAt },
        cookies: [{ sessionId, keep }, ...(await endOlder(older))],
      };
    },

    /**
     * Ends this person's sessions and the ones older than their newest; a newer one of someone else
     * stays. `userId` only picks among the caller's own cookies.
     */
    async logOut(cookies: RememberedCookie[], userId: string): Promise<WebSessionResult> {
      const sorted = cookies.toSorted(byNewest);
      const at = sorted.findIndex((cookie) => cookie.userId === userId);
      const [newest, ...older] = at < 0 ? [] : sorted.slice(at);
      if (!newest) return { kind: "logged_out", cookies: [] };
      const rotated = await deps.sessions.refresh(newest.token);
      if (rotated !== "ended") {
        const { accessToken, refreshToken } = rotated.session;
        try {
          await deps.sessions.logOut(accessToken);
        } catch (error) {
          const kept = keepForRetry(newest, refreshToken);
          return { kind: "failed", error, cookies: [kept, ...(await endOlder(older))] };
        }
      }
      return { kind: "logged_out", cookies: [clear(newest), ...(await endOlder(older))] };
    },
  };
}

export type WebSessions = ReturnType<typeof createWebSessions>;
