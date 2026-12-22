// The web's typed API client (ADR 0016), as the signed-in person. Features call getApi() from
// their own api.ts.
import type { ApiClient, ApiResult } from "@jovi/shared";
import { getConfig } from "./config";
import { getWebAuth } from "./features/auth";
import { createWebApi } from "./web-api";

export { createWebApi, type WebApiOptions } from "./web-api";

let api: ApiClient | undefined;

/** An OK answer for a session that ended while it was on its way (B390). */
const sessionEnded: ApiResult<never> = {
  ok: false,
  error: { code: "session_ended", message: "The session ended" },
};

/**
 * The one client, built on first use, as the tab's signed-in person: it sends their token, and
 * a 401 for that token signs them out. A remembered session (B118) first tries one refresh and
 * retries the call. An answer that comes after the session ended is dropped, so it reaches no
 * saved read, file or next step of the next person (B390). Throws before config loaded (main.tsx loads it first).
 */
export function getApi(): ApiClient {
  if (!api) {
    const { sessionStore, sessionRun, remembered } = getWebAuth();
    const client = createWebApi({
      baseUrl: getConfig().EXPO_PUBLIC_API_URL,
      getAccessToken: () => sessionStore.accessToken(),
      onUnauthorized: (sentToken) => {
        if (!remembered.isOn()) void sessionStore.signOutIfToken(sentToken);
      },
    });
    const call: ApiClient["call"] = async (route, input) => {
      const run = sessionRun.current();
      const isOver = () => sessionRun.current() !== run;
      const send = async () => {
        const answer = await client.call(route, input);
        return answer.ok && isOver() ? sessionEnded : answer;
      };
      const first = await send();
      if (first.ok || first.status !== 401 || isOver() || !remembered.isOn()) return first;
      return (await remembered.renewAfter401()) && !isOver() ? send() : first;
    };
    api = { call };
  }
  return api;
}
