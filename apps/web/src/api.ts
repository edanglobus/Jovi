// The web's typed API client (ADR 0016), as the signed-in person. Features call getApi() from
// their own api.ts.
import type { ApiClient, ApiResult } from "@jovi/shared";
import { getConfig } from "./config";
import { getWebAuth } from "./features/auth";
import { createWebApi } from "./web-api";

export { createWebApi, type WebApiOptions } from "./web-api";

let api: ApiClient | undefined;

/** The answer to a call whose session ended while it was on its way (B390). */
const sessionEnded: ApiResult<never> = {
  ok: false,
  error: { code: "session_ended", message: "The session ended" },
};

/**
 * The one client, built on first use, as the tab's signed-in person: it sends their token, and
 * a 401 for that token signs them out. A remembered session (B118) first tries one refresh and
 * retries the call. An answer that comes after the session ended is dropped, OK or not, so it
 * reaches no saved read, file or next step of the next person, and a call still waiting for its
 * token never goes out with the next person's (B390). A step outside this client (a file PUT)
 * must check `sessionRun` itself. Throws before config loaded (main.tsx loads it first).
 */
export function getApi(): ApiClient {
  if (!api) {
    const { sessionStore, sessionRun, remembered } = getWebAuth();
    const baseUrl = getConfig().EXPO_PUBLIC_API_URL;
    const call: ApiClient["call"] = async (route, input) => {
      const run = sessionRun.current();
      let endedHere = false;
      const isOver = () => sessionRun.current() !== run;
      // One per call, so a 401 is known by the token that this call sent.
      const client = createWebApi({
        baseUrl,
        getAccessToken: async () => {
          const token = await sessionStore.accessToken();
          return isOver() ? null : token;
        },
        onUnauthorized: (sentToken) => {
          if (isOver() || remembered.isOn()) return;
          // At once, not after the answer's body: that one may never come (B604).
          remembered.endAfter401(sentToken);
          endedHere = isOver();
        },
      });
      const send = async () => {
        const answer = await client.call(route, input);
        // The call that ended the session still answers its 401.
        return isOver() && !endedHere ? sessionEnded : answer;
      };
      const first = await send();
      if (first.ok || first.status !== 401 || isOver() || !remembered.isOn()) return first;
      const renewed = await remembered.renewAfter401();
      if (isOver()) return sessionEnded;
      return renewed ? send() : first;
    };
    api = { call };
  }
  return api;
}
