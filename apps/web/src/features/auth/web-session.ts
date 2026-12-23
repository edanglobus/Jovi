// The web side of "Stay logged in for 30 days" (B118, spec 2026-12-15-0135-web-stay-logged-in).
// The refresh token lives only in the API's HttpOnly cookie; the page keeps the access token in
// memory. The routes are called on the web's own origin, so the cookie stays first-party.
import {
  createApiClient,
  endWebSession,
  refreshWebSession,
  startWebSession,
  WEB_SESSION_HEADER,
  type WebAccess,
} from "@jovi/shared";

/** What a refresh answered: a new access token, "ended" (422: log in again) or "failed" (retry). */
export type WebRefresh = WebAccess | "ended" | "failed";

/** "refused": no cookie was set. "lost": no answer in time, so a cookie may be set. */
export type WebStart = WebAccess | "refused" | "lost";

export interface WebSessionApi {
  /** Hands a fresh log in to the API. */
  start(accessToken: string, refreshToken: string): Promise<WebStart>;
  refresh(): Promise<WebRefresh>;
  /** Ends this person's remembered session on the server; false when it could not. */
  end(userId: string): Promise<boolean>;
}

/** How long a log in or log out waits for one answer, so that a hung call holds no button. */
const LIMIT_MS = 10 * 1000;

/** Throws when `work` has not answered in time. What it still does later is the caller's to drop. */
export function withinLimit<T>(work: Promise<T>, limitMs = LIMIT_MS): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("No answer in time")), limitMs);
  });
  return Promise.race([work, limit]).finally(() => clearTimeout(timer));
}

/** The page's own origin; the tests' node has no `location`. */
const sameOrigin = () =>
  typeof location === "undefined" ? "http://localhost" : globalThis.location.origin;

const clientWith = (bearer: string | null) =>
  createApiClient({
    baseUrl: sameOrigin(),
    fetch: (url, init) => {
      init.headers.set(WEB_SESSION_HEADER, "1");
      return fetch(url, { ...init, credentials: "same-origin" });
    },
    getAccessToken: async () => bearer,
    // These routes answer 422, never 401: nothing to sign out here.
    onUnauthorized: () => undefined,
    newId: () => crypto.randomUUID(),
  });

export function createWebSessionApi(): WebSessionApi {
  const client = clientWith(null);
  return {
    async start(accessToken, refreshToken) {
      const call = clientWith(accessToken).call(startWebSession, { body: { refreshToken } });
      const result = await withinLimit(call).catch(() => null);
      if (result?.ok) return result.value;
      return (result?.status ?? 0) >= 400 ? "refused" : "lost";
    },
    async refresh() {
      const result = await client.call(refreshWebSession, {});
      if (result.ok) return result.value;
      return result.status === 422 ? "ended" : "failed";
    },
    end(userId) {
      const call = client.call(endWebSession, { body: { userId } });
      return withinLimit(call).then(
        ({ ok }) => ok,
        () => false,
      );
    },
  };
}
