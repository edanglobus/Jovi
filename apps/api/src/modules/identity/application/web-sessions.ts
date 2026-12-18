// Web "Stay logged in for 30 days" (B118, spec 2026-12-15-0135-web-stay-logged-in). Order
// matters: nothing is used up before a step that can fail without harm, and once a refresh token
// is rotated every path sets the new one in the cookie or ends the session on purpose.
import type { WebAccess } from "@jovi/shared";
import { z } from "zod";
import { AppError } from "../../../platform/errors";
import type { Logger } from "../../../platform/logger";
import type { LoginSessions, WebSessionStore } from "./ports";

/** Cookie life after a failure that follows a rotation: enough for the web's retry. */
export const RETRY_COOKIE_SECONDS = 60 * 60;

/** What the route does with the cookie: set this token for this long, or clear it. */
export type CookieChange = { token: string; maxAgeSeconds: number } | "clear";

export type WebSessionResult =
  | { kind: "signed_in"; access: WebAccess; cookie: CookieChange }
  /** 422 session_invalid. `cookie` absent: leave it alone. */
  | { kind: "ended"; cookie?: CookieChange }
  | { kind: "logged_out"; cookie: CookieChange }
  /** Failed after the token was rotated: set the new cookie, then answer the error. */
  | { kind: "failed"; error: unknown; cookie: CookieChange };

export interface WebSessionDeps {
  sessions: LoginSessions;
  store: WebSessionStore;
  logger: Logger;
  now: () => number;
}

const uuid = z.uuid();
const ended = (cookie?: CookieChange): WebSessionResult =>
  cookie ? { kind: "ended", cookie } : { kind: "ended" };

export function createWebSessions(deps: WebSessionDeps) {
  const secondsUntil = (at: Date) => Math.floor((at.getTime() - deps.now()) / 1000);

  /** Ends a rotated session nobody will hold; a failure is logged (no token) and swallowed. */
  const endQuietly = async (accessToken: string, reason: string) => {
    try {
      await deps.sessions.logOut(accessToken);
    } catch (error) {
      deps.logger.warn("web session log out failed", {
        reason,
        code: error instanceof AppError ? error.code : "unknown",
      });
    }
  };

  const retryCookie = (token: string): CookieChange => ({
    token,
    maxAgeSeconds: RETRY_COOKIE_SECONDS,
  });

  return {
    /** The bearer's session gets its 30-day cap first, then the body token is rotated. */
    async start(
      caller: { userId: string; sessionId?: string | undefined },
      refreshToken: string,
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
      const { accessToken, expiresAt } = rotated.session;
      return {
        kind: "signed_in",
        access: { accessToken, expiresAt },
        cookie: { token: rotated.session.refreshToken, maxAgeSeconds },
      };
    },

    /** Rotates the cookie token; a session never remembered or past its cap is ended. */
    async refresh(cookieToken: string | undefined): Promise<WebSessionResult> {
      if (!cookieToken) return ended("clear");
      const rotated = await deps.sessions.refresh(cookieToken);
      if (rotated === "ended") return ended("clear");
      let notAfter: Date | null;
      try {
        notAfter = await deps.store.endsAt(rotated.sessionId, rotated.userId);
      } catch (error) {
        return { kind: "failed", error, cookie: retryCookie(rotated.session.refreshToken) };
      }
      const maxAgeSeconds = notAfter ? secondsUntil(notAfter) : 0;
      if (maxAgeSeconds <= 0) {
        await endQuietly(rotated.session.accessToken, notAfter ? "past_cap" : "never_remembered");
        return ended("clear");
      }
      const { accessToken, expiresAt } = rotated.session;
      return {
        kind: "signed_in",
        access: { accessToken, expiresAt },
        cookie: { token: rotated.session.refreshToken, maxAgeSeconds },
      };
    },

    /** Rotates once for a fresh access token, then ends that session through Supabase Auth. */
    async logOut(cookieToken: string | undefined): Promise<WebSessionResult> {
      if (!cookieToken) return { kind: "logged_out", cookie: "clear" };
      const rotated = await deps.sessions.refresh(cookieToken);
      if (rotated === "ended") return { kind: "logged_out", cookie: "clear" };
      try {
        await deps.sessions.logOut(rotated.session.accessToken);
      } catch (error) {
        return { kind: "failed", error, cookie: retryCookie(rotated.session.refreshToken) };
      }
      return { kind: "logged_out", cookie: "clear" };
    },
  };
}

export type WebSessions = ReturnType<typeof createWebSessions>;
