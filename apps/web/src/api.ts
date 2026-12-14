// The web's typed API client (ADR 0016): the same createApiClient as the phone, with the
// browser's fetch and crypto. Features call getApi() from their own api.ts.
import { type ApiClient, type ApiClientOptions, createApiClient } from "@jovi/shared";
import { getConfig } from "./config";
import { getWebAuth } from "./features/auth";

export type WebApiOptions = Pick<ApiClientOptions, "baseUrl"> &
  Partial<Pick<ApiClientOptions, "getAccessToken" | "onUnauthorized">>;

/** Without options: no token, and a 401 has no one to sign out. */
export function createWebApi(options: WebApiOptions): ApiClient {
  return createApiClient({
    baseUrl: options.baseUrl,
    // Read the globals at call time, not import time, so tests and polyfills can swap them.
    fetch: (url, init) => fetch(url, init),
    getAccessToken: options.getAccessToken ?? (async () => null),
    onUnauthorized:
      options.onUnauthorized ??
      (() => {
        // No session given: nothing to sign out.
      }),
    newId: () => crypto.randomUUID(),
  });
}

let api: ApiClient | undefined;

/**
 * The one client, built on first use, as the tab's signed-in person: it sends their token, and
 * a 401 for that token signs them out. Throws before config loaded (main.tsx loads it first).
 */
export function getApi(): ApiClient {
  if (!api) {
    const { sessionStore } = getWebAuth();
    api = createWebApi({
      baseUrl: getConfig().EXPO_PUBLIC_API_URL,
      getAccessToken: () => sessionStore.accessToken(),
      onUnauthorized: (sentToken) => {
        void sessionStore.signOutIfToken(sentToken);
      },
    });
  }
  return api;
}
