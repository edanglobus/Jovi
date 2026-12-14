// The web's typed API client (ADR 0016): the same createApiClient as the phone, with the
// browser's fetch and crypto. Features call getApi() from their own api.ts.
import { type ApiClient, type ApiClientOptions, createApiClient } from "@jovi/shared";
import { getConfig } from "./config";

export type WebApiOptions = Pick<ApiClientOptions, "baseUrl"> &
  Partial<Pick<ApiClientOptions, "getAccessToken" | "onUnauthorized">>;

/** No session before log in (B97): no token, and a 401 has no one to sign out. */
export function createWebApi(options: WebApiOptions): ApiClient {
  return createApiClient({
    baseUrl: options.baseUrl,
    // Read the globals at call time, not import time, so tests and polyfills can swap them.
    fetch: (url, init) => fetch(url, init),
    getAccessToken: options.getAccessToken ?? (async () => null),
    onUnauthorized:
      options.onUnauthorized ??
      (() => {
        // Nothing to sign out before log in exists (B97).
      }),
    newId: () => crypto.randomUUID(),
  });
}

let api: ApiClient | undefined;

/** The one client, built on first use. Throws before config loaded (main.tsx loads it first). */
export function getApi(): ApiClient {
  api ??= createWebApi({ baseUrl: getConfig().EXPO_PUBLIC_API_URL });
  return api;
}
