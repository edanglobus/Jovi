// The web's one auth client and session store, built from config on first use, and which page
// a session gets. Owner or tech comes from the token's businesses claim (ADR 0010): display
// only, the API checks every call.
import {
  type ApiClient,
  type AuthClient,
  businessesFromToken,
  canUseOwnerWeb,
  createSessionStore,
  isReadableToken,
  type SessionState,
  type SessionStore,
  unconfiguredAuthClient,
  webStayLoggedIn,
} from "@jovi/shared";
import { getConfig } from "../../config";
import { createWebApi } from "../../web-api";
import { type LiveJobs, unconfiguredLiveJobs } from "./live-jobs";
import { createSessionRun, type SessionRun } from "./session-run";
import {
  createSupabaseWeb,
  type LogOutCardStore,
  noLogOutCard,
  noRememberedSession,
  noSessionAdopter,
  noSessionRefresher,
  type RememberedSession,
  type SessionRefresher,
  type WebSessionAdopter,
} from "./supabase-auth-client";

interface WebAuth {
  authClient: AuthClient;
  /** Keeps the session the API's password log in or reset answers (B134). */
  adopter: WebSessionAdopter;
  /** A new token after the business setup (B275), so it holds the new business; false when it failed or the person changed. */
  refresher: SessionRefresher;
  sessionStore: SessionStore;
  /** One person's time signed in (B390): what they left on the page goes when it ends. */
  sessionRun: SessionRun;
  liveJobs: LiveJobs;
  /** What the API client does after a 401: one refresh when remembered (B118), else the end. */
  remembered: RememberedSession;
  /** Shown in place of the app: the session died after Log out was pressed, the retry stays (B442). */
  logOutCard: LogOutCardStore;
}

let webAuth: WebAuth | undefined;

/** Built after config loaded (main.tsx). No Supabase in config: sign-in fails closed, live stays down. */
export function getWebAuth(): WebAuth {
  if (!webAuth) {
    const config = getConfig();
    const url = config.EXPO_PUBLIC_SUPABASE_URL;
    const key = config.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    const { authClient, adopter, refresher, liveJobs, remembered, logOutCard } =
      url && key
        ? createSupabaseWeb(url, key, { stayLoggedIn: webStayLoggedIn(config) })
        : {
            authClient: unconfiguredAuthClient,
            adopter: noSessionAdopter,
            refresher: noSessionRefresher,
            liveJobs: unconfiguredLiveJobs,
            remembered: noRememberedSession,
            logOutCard: noLogOutCard,
          };
    const sessionStore = createSessionStore(authClient);
    const sessionRun = createSessionRun(sessionStore);
    webAuth = {
      authClient,
      adopter,
      refresher: {
        // A refresh is a step between two writes (setup): false when the person changed (B390).
        async refreshSession() {
          const run = sessionRun.current();
          return (await refresher.refreshSession()) && sessionRun.current() === run;
        },
      },
      liveJobs,
      remembered,
      logOutCard,
      sessionStore,
      sessionRun,
    };
  }
  return webAuth;
}

export type WebPage = "loading" | "log_in" | "set_up" | "owner" | "use_phone_app";

/** A readable token with no business is a new owner: setup (B275). Unreadable fails closed. */
export function pageFor(state: SessionState): WebPage {
  if (state.status === "loading") return "loading";
  if (state.status === "signed_out") return "log_in";
  const { accessToken } = state.session;
  const businesses = businessesFromToken(accessToken);
  if (canUseOwnerWeb(businesses)) return "owner";
  const noBusiness = Object.keys(businesses).length === 0 && isReadableToken(accessToken);
  return noBusiness ? "set_up" : "use_phone_app";
}

/**
 * The Log out button. Throws when the browser may still remember the person and the server could
 * not end that: they stay signed in. The session store hears the end from the auth client.
 */
export const logOut = (): Promise<void> => getWebAuth().authClient.signOut();

/** The API with no token, for the public log in and reset routes (B134). Read config each call. */
export const publicApi = (): Pick<ApiClient, "call"> =>
  createWebApi({ baseUrl: getConfig().EXPO_PUBLIC_API_URL });

/** Whether the log in page offers "Stay logged in for 30 days" (only where the origin serves it). */
export const offersStayLoggedIn = (): boolean => webStayLoggedIn(getConfig());
