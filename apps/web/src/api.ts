// The web's typed API client (ADR 0016), as the signed-in person. Features call getApi() from
// their own api.ts.
import type { ApiClient } from "@jovi/shared";
import { getConfig } from "./config";
import { getWebAuth } from "./features/auth";
import { createWebApi } from "./web-api";

export { createWebApi, type WebApiOptions } from "./web-api";

let api: ApiClient | undefined;

/**
 * The one client, built on first use, as the tab's signed-in person: it sends their token, and
 * a 401 for that token signs them out. A remembered session (B118) first tries one refresh and
 * retries the call. Throws before config loaded (main.tsx loads it first).
 */
export function getApi(): ApiClient {
  if (!api) {
    const { sessionStore, remembered } = getWebAuth();
    const client = createWebApi({
      baseUrl: getConfig().EXPO_PUBLIC_API_URL,
      getAccessToken: () => sessionStore.accessToken(),
      onUnauthorized: (sentToken) => {
        if (!remembered.isOn()) void sessionStore.signOutIfToken(sentToken);
      },
    });
    const call: ApiClient["call"] = async (route, input) => {
      const first = await client.call(route, input);
      if (first.ok || first.status !== 401 || !remembered.isOn()) return first;
      return (await remembered.renewAfter401()) ? client.call(route, input) : first;
    };
    api = { call };
  }
  return api;
}
