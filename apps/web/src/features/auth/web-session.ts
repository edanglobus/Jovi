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

export interface WebSessionApi {
  /** Hands a fresh log in to the API; null when it could not (the log in stays tab-only). */
  start(accessToken: string, refreshToken: string): Promise<WebAccess | null>;
  refresh(): Promise<WebRefresh>;
  /** Ends the session on the server; false when it could not (the person stays signed in). */
  end(): Promise<boolean>;
}

/** The page's own origin; the tests' node has no `location`. */
const sameOrigin = () =>
  typeof location === "undefined" ? "http://localhost" : globalThis.location.origin;

export function createWebSessionApi(): WebSessionApi {
  let bearer: string | null = null;
  const client = createApiClient({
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

  return {
    async start(accessToken, refreshToken) {
      bearer = accessToken;
      try {
        const result = await client.call(startWebSession, { body: { refreshToken } });
        return result.ok ? result.value : null;
      } finally {
        bearer = null;
      }
    },
    async refresh() {
      const result = await client.call(refreshWebSession, {});
      if (result.ok) return result.value;
      return result.status === 422 ? "ended" : "failed";
    },
    async end() {
      return (await client.call(endWebSession, {})).ok;
    },
  };
}
