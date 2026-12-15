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
} from "@jovi/shared";
import { getConfig } from "../../config";
import { type LiveJobs, unconfiguredLiveJobs } from "./live-jobs";
import { createSupabaseWeb } from "./supabase-auth-client";

interface WebAuth {
  authClient: AuthClient;
  sessionStore: SessionStore;
  liveJobs: LiveJobs;
}

let webAuth: WebAuth | undefined;

/** Built after config loaded (main.tsx). No Supabase in config: sign-in fails closed, live stays down. */
export function getWebAuth(): WebAuth {
  if (!webAuth) {
    const config = getConfig();
    const url = config.EXPO_PUBLIC_SUPABASE_URL;
    const key = config.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    const { authClient, liveJobs } =
      url && key
        ? createSupabaseWeb(url, key)
        : { authClient: unconfiguredAuthClient, liveJobs: unconfiguredLiveJobs };
    webAuth = { authClient, liveJobs, sessionStore: createSessionStore(authClient) };
  }
  return webAuth;
}

export type WebPage = "loading" | "log_in" | "owner" | "use_phone_app";

export function pageFor(state: SessionState): WebPage {
  if (state.status === "loading") return "loading";
  if (state.status === "signed_out") return "log_in";
  return canUseOwnerWeb(businessesFromToken(state.session.accessToken)) ? "owner" : "use_phone_app";
}

export const logOut = () => getWebAuth().sessionStore.signOut();
