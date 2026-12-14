// Who is signed in, for the whole app. The root layout picks Welcome or the tabs from it, and
// the API client reads the access token from it.
import type { AuthClient, AuthSession } from "./auth-client";

export type SessionState =
  | { status: "loading" }
  | { status: "signed_out" }
  | { status: "signed_in"; session: AuthSession };

/** The same four tabs for owner and tech (standards/mobile/features.md). */
export const APP_TABS = ["today", "jobs", "money", "me"] as const;
export type AppTab = (typeof APP_TABS)[number];

export type ShellScreen = "loading" | "welcome" | "tabs";

export const screenFor = (state: SessionState): ShellScreen =>
  state.status === "loading" ? "loading" : state.status === "signed_in" ? "tabs" : "welcome";

export function createSessionStore(auth: AuthClient) {
  let state: SessionState = { status: "loading" };
  const listeners = new Set<() => void>();
  const set = (session: AuthSession | null) => {
    state = session ? { status: "signed_in", session } : { status: "signed_out" };
    for (const listener of listeners) listener();
  };

  return {
    state: () => state,
    /** For React's useSyncExternalStore. */
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    /** Reads the saved session once, then follows sign-in, refresh and sign-out. */
    async start() {
      auth.onSessionChange(set);
      set(await auth.getSession());
    },
    async signOut() {
      await auth.signOut();
      set(null);
    },
    /** Asks the client each time, so a refreshed token is used. */
    async accessToken() {
      return (await auth.getSession())?.accessToken ?? null;
    },
  };
}

export type SessionStore = ReturnType<typeof createSessionStore>;
