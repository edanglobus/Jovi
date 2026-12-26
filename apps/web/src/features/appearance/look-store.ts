// The look (B672) and the background (B673) this browser keeps: two plain words in localStorage,
// nothing personal, so sign out leaves them. `public/look.js` reads the same keys before the app runs.
import {
  type BackgroundChoice,
  backgroundChoiceOf,
  type LookChoice,
  lookChoiceOf,
  shownLook,
} from "@jovi/shared";

type Kept = Pick<Storage, "getItem" | "setItem">;

/** One saved choice. `choiceOf` makes a choice of any saved word. */
function createChoiceStore<T extends string>(
  storage: Kept,
  key: string,
  choiceOf: (saved: string | null) => T,
) {
  const read = () => {
    try {
      return storage.getItem(key);
    } catch {
      return null;
    }
  };
  // Kept here too, so a refused save still works until the page closes.
  let choice = choiceOf(read());
  const listeners = new Set<() => void>();
  const tellAll = () => {
    for (const listener of listeners) listener();
  };
  return {
    choice: () => choice,
    pick(next: T) {
      choice = next;
      try {
        storage.setItem(key, next);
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
    tellAll,
  };
}

interface LookOptions {
  storage: Kept;
  /** `(prefers-color-scheme: dark)`: the computer is set to dark. */
  darkQuery: MediaQueryList;
}

export function createLookStore({ storage, darkQuery }: LookOptions) {
  const { tellAll, ...store } = createChoiceStore<LookChoice>(storage, "jovi.look", lookChoiceOf);
  darkQuery.addEventListener("change", () => {
    if (store.choice() === "device") tellAll();
  });
  return { ...store, look: () => shownLook(store.choice(), darkQuery.matches) };
}

export const createBackgroundStore = ({ storage }: { storage: Kept }) =>
  createChoiceStore<BackgroundChoice>(storage, "jovi.background", backgroundChoiceOf);

// Read at call time: a browser that blocks storage throws on the name itself.
const browserStorage: Kept = {
  getItem: (key) => localStorage.getItem(key),
  setItem: (key, value) => localStorage.setItem(key, value),
};

let lookStore: ReturnType<typeof createLookStore> | undefined;
let backgroundStore: ReturnType<typeof createBackgroundStore> | undefined;

/** This page's one store of the look, made on the first ask. */
export function getLookStore() {
  lookStore ??= createLookStore({
    storage: browserStorage,
    darkQuery: matchMedia("(prefers-color-scheme: dark)"),
  });
  return lookStore;
}

/** This page's one store of the background, made on the first ask. */
export function getBackgroundStore() {
  backgroundStore ??= createBackgroundStore({ storage: browserStorage });
  return backgroundStore;
}
