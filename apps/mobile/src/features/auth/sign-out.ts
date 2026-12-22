// Sign out: first the steps that need the session (removing the push token), then the session
// ends, then the steps other features add (wiping their saved data), awaited: the phone cache is
// wiped on sign out (product-spec.md 8.6). A step that fails never stops the others or the sign out.
import type { SessionStore } from "@jovi/shared";

export function createSignOut(store: Pick<SessionStore, "signOut">) {
  const before = new Set<() => Promise<void>>();
  const steps = new Set<() => Promise<void>>();
  const add = (set: Set<() => Promise<void>>, step: () => Promise<void>) => {
    set.add(step);
    return () => {
      set.delete(step);
    };
  };
  return {
    async signOut() {
      const results = await Promise.allSettled([...before].map((step) => step()));
      for (const result of results) {
        if (result.status === "fulfilled") continue;
        const error: unknown = result.reason;
        console.warn(
          "before sign out step failed",
          error instanceof Error ? error.name : "unknown",
        );
      }
      try {
        await store.signOut();
      } finally {
        await Promise.allSettled([...steps].map((step) => step()));
      }
    },
    /** Adds a step that runs before every sign out, while signed in (keep it short: it waits). */
    onBeforeSignOut: (step: () => Promise<void>): (() => void) => add(before, step),
    /** Adds a step that runs after every sign out; answers how to take it away. */
    onSignOut: (step: () => Promise<void>): (() => void) => add(steps, step),
  };
}
