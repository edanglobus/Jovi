// Sign out, then the steps other features add (wiping their saved data), awaited: the phone
// cache is wiped on sign out (product-spec.md 8.6). A step that fails never stops the others.
import type { SessionStore } from "@jovi/shared";

export function createSignOut(store: Pick<SessionStore, "signOut">) {
  const steps = new Set<() => Promise<void>>();
  return {
    async signOut() {
      try {
        await store.signOut();
      } finally {
        await Promise.allSettled([...steps].map((step) => step()));
      }
    },
    /** Adds a step that runs after every sign out; answers how to take it away. */
    onSignOut(step: () => Promise<void>): () => void {
      steps.add(step);
      return () => {
        steps.delete(step);
      };
    },
  };
}
