// The web's one auth client and session store, built from config on first use, and which page
// a session gets. Owner or tech comes from the token's businesses claim (ADR 0010): display
// only, the API checks every call.
import {
  type AuthClient,
  businessesFromToken,
  canUseOwnerWeb,
  createSessionStore,
  type SessionState,
  type SessionStore,
  unconfiguredAuthClient,
  webStayLoggedIn,
} from "@jovi/shared";
import { getConfig } from "../../config";
import { type LiveJobs, unconfiguredLiveJobs } from "./live-jobs";
import {
  createSupabaseWeb,
  noRememberedSession,
  type RememberedSession,
} from "./supabase-auth-client";

interface WebAuth {
  authClient: AuthClient;
  sessionStore: SessionStore;
  liveJobs: LiveJobs;
  /** "Stay logged in for 30 days" (B118): the API client's one refresh after a 401. */
  remembered: RememberedSession;
}

let webAuth: WebAuth | undefined;

/** Built after config loaded (main.tsx). No Supabase in config: sign-in fails closed, live stays down. */
export function getWebAuth(): WebAuth {
  if (!webAuth) {
    const config = getConfig();
    const url = config.EXPO_PUBLIC_SUPABASE_URL;
    const key = config.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    const { authClient, liveJobs, remembered } =
      url && key
        ? createSupabaseWeb(url, key, { stayLoggedIn: webStayLoggedIn(config) })
        : {
            authClient: unconfiguredAuthClient,
            liveJobs: unconfiguredLiveJobs,
            remembered: noRememberedSession,
          };
    webAuth = { authClient, liveJobs, remembered, sessionStore: createSessionStore(authClient) };
  }
  return webAuth;
}

export type WebPage = "loading" | "log_in" | "owner" | "use_phone_app";

export function pageFor(state: SessionState): WebPage {
  if (state.status === "loading") return "loading";
  if (state.status === "signed_out") return "log_in";
  return canUseOwnerWeb(businessesFromToken(state.session.accessToken)) ? "owner" : "use_phone_app";
}

/** Throws when a remembered session could not be ended on the server: the person stays signed in. */
export async function logOut(): Promise<void> {
  const { authClient, remembered, sessionStore } = getWebAuth();
  // Remembered: end it first, outside the store, whose signOut clears the state even when the
  // client throws. Once ended the store's own signOut only clears the (empty) tab session.
  if (remembered.isOn()) await authClient.signOut();
  await sessionStore.signOut();
}

/** Whether the log in page offers "Stay logged in for 30 days" (only where the origin serves it). */
export const offersStayLoggedIn = (): boolean => webStayLoggedIn(getConfig());
