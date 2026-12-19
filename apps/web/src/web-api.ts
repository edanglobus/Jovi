// The web's API client maker (ADR 0016): the same createApiClient as the phone, with the
// browser's fetch and crypto. No auth import, so the auth feature can call public routes
// (B134 log in) without a loop through api.ts.
import { type ApiClient, type ApiClientOptions, createApiClient } from "@jovi/shared";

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
