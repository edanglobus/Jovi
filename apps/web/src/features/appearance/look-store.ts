// The look this browser keeps (B672): a plain word in localStorage, nothing personal, so sign out
// leaves it. `public/look.js` reads the same key before the app runs.
import { type LookChoice, lookChoiceOf, shownLook } from "@jovi/shared";

const KEY = "jovi.look";

interface Options {
  storage: Pick<Storage, "getItem" | "setItem">;
  /** `(prefers-color-scheme: dark)`: the computer is set to dark. */
  darkQuery: MediaQueryList;
}

function savedChoice(storage: Options["storage"]): LookChoice {
  try {
    return lookChoiceOf(storage.getItem(KEY));
  } catch {
    return lookChoiceOf(null);
  }
}

export function createLookStore({ storage, darkQuery }: Options) {
  // Kept here too, so a refused save still works until the page closes.
  let choice = savedChoice(storage);
  const listeners = new Set<() => void>();
  const tellAll = () => {
    for (const listener of listeners) listener();
  };
  darkQuery.addEventListener("change", () => {
    if (choice === "device") tellAll();
  });
  return {
    choice: () => choice,
    look: () => shownLook(choice, darkQuery.matches),
    pick(next: LookChoice) {
      choice = next;
      try {
        storage.setItem(KEY, next);
      } catch {
        // Blocked or full: the pick holds for this page.
      }
      tellAll();
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

let store: ReturnType<typeof createLookStore> | undefined;

/** This page's one store, made on the first ask. */
export function getLookStore() {
  store ??= createLookStore({
    // Read at call time: a browser that blocks storage throws on the name itself.
    storage: {
      getItem: (key) => localStorage.getItem(key),
      setItem: (key, value) => localStorage.setItem(key, value),
    },
    darkQuery: matchMedia("(prefers-color-scheme: dark)"),
  });
  return store;
}
