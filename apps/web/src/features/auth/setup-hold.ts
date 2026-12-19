// Holds the setup page while a business setup runs (B275): the refresh puts the business in the
// token before its phone is saved, and the gate must not jump to the owner pages half done.
import type { WebPage } from "./web-auth";

const listeners = new Set<() => void>();
let holds = 0;

const emit = () => {
  for (const listener of listeners) listener();
};

/** Keeps the setup page up until the returned release runs (call it once, in a finally). */
export function holdSetUpPage(): () => void {
  holds += 1;
  emit();
  let released = false;
  return () => {
    if (released) return;
    released = true;
    holds -= 1;
    emit();
  };
}

export const setUpHold = {
  isHeld: () => holds > 0,
  /** For React's useSyncExternalStore. */
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};

/** While held, a token that already holds the business still gets the setup page. */
export const heldPage = (page: WebPage, held: boolean): WebPage =>
  held && page === "owner" ? "set_up" : page;
