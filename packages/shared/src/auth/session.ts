// Who is signed in, for the whole app. Each app picks its first screen from it, and the API
// client reads the access token from it.
import type { AuthClient, AuthSession } from "./auth-client";

export type SessionState =
  | { status: "loading" }
  | { status: "signed_out" }
  | { status: "signed_in"; session: AuthSession };

/** The phone shell for a session: loading while the saved session is read, then Welcome or the
 * tabs. Here, not in the app's auth feature, so any feature's tests can check it (B278). */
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
      try {
        await auth.signOut();
      } finally {
        set(null);
      }
    },
    /** A 401 ends the session only if it was for the current token, not an older one. */
    async signOutIfToken(sentToken: string | null) {
      const current = state.status === "signed_in" ? state.session.accessToken : null;
      if (sentToken !== null && sentToken === current) await this.signOut();
    },
    /** Asks the client each time, so a refreshed token is used. */
    async accessToken() {
      return (await auth.getSession())?.accessToken ?? null;
    },
  };
}

export type SessionStore = ReturnType<typeof createSessionStore>;
