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
  /** One up when the person changes or goes, so an answer asked before is known as late (B396). */
  let changes = 0;
  const personIn = (one: SessionState) => (one.status === "signed_in" ? one.session.userId : null);
  const set = (session: AuthSession | null) => {
    const before = personIn(state);
    state = session ? { status: "signed_in", session } : { status: "signed_out" };
    if (before !== personIn(state)) changes += 1;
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
    /**
     * Reads the saved session once, then follows sign-in, refresh and sign-out. The read is
     * dropped if someone came or left meanwhile.
     */
    async start() {
      auth.onSessionChange(set);
      let asked = changes;
      const held = (await auth.heldSession?.().catch(() => null)) ?? null;
      if (held && asked === changes) {
        set(held);
        asked = changes;
      }
      const saved = await auth.getSession();
      if (asked !== changes) return;
      // Still held: the refresh found no network. A session that is over is no longer on the device.
      // Nor is one over because the device could not be read.
      if (!saved && held && (await auth.heldSession?.().catch(() => held))) return;
      if (asked === changes) set(saved);
    },
    /** Signs out who is signed in now, never someone who comes before the client answers. */
    async signOut() {
      const asked = changes;
      try {
        await auth.signOut();
      } finally {
        if (asked === changes) set(null);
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
