// One run is one person's time signed in (B390). It ends when the session goes from a person to
// no one or to someone else; a refreshed token keeps it.
// Spec: agent-os/specs/2026-12-22-1100-clear-reads-on-sign-out
import type { SessionStore } from "@jovi/shared";

export function createSessionRun(session: Pick<SessionStore, "state" | "subscribe">) {
  const personNow = () => {
    const state = session.state();
    return state.status === "signed_in" ? state.session.userId : null;
  };
  const steps = new Set<() => void>();
  const listeners = new Set<() => void>();
  let person = personNow();
  // A number, not the user id: the same person logged in again is a new run.
  let run = 0;

  session.subscribe(() => {
    const last = person;
    person = personNow();
    if (last === null || last === person) return;
    run += 1;
    // Clean up first, so a page told of the new run never sees the old one's data.
    for (const step of steps) step();
    for (const listener of listeners) listener();
  });

  return {
    current: () => run,
    /** For React's useSyncExternalStore. */
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    /** A clean up step for each end, for the life of the page. */
    onEnd(step: () => void) {
      steps.add(step);
    },
  };
}

export type SessionRun = ReturnType<typeof createSessionRun>;
