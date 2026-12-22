// Who is signed in, for the whole app. Each app picks its first screen from it, and the API
// client reads the access token from it.
import type { AuthClient, AuthSession } from "./auth-client";

export type SessionState =
  | { status: "loading" }
  | { status: "signed_out" }
  | { status: "signed_in"; session: AuthSession };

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

/**
 * Runs `leave` each time the signed-in person is gone, however the session ended (sign out, a 401,
 * another person signs in). A refreshed session is the same person. Answers how to stop.
 */
export function onPersonLeaves(
  session: Pick<SessionStore, "state" | "subscribe">,
  leave: () => void,
): () => void {
  const personNow = () => {
    const state = session.state();
    return state.status === "signed_in" ? state.session.userId : null;
  };
  let person = personNow();
  return session.subscribe(() => {
    const before = person;
    person = personNow();
    if (before !== null && before !== person) leave();
  });
}
