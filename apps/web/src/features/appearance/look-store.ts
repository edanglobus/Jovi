// The look (B672) and the background (B673) this browser keeps: plain words in localStorage,
// nothing personal, so sign out leaves them. `public/look.js` reads the same keys before the app runs.
import {
  type BackgroundChoice,
  backgroundChoiceOf,
  createChoiceStore,
  type KeptWords,
  type LookChoice,
  lookChoiceOf,
  shownLook,
} from "@jovi/shared";
import { browserStorage } from "../new-look";

interface LookOptions {
  storage: KeptWords;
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

export const createBackgroundStore = ({ storage }: { storage: KeptWords }) =>
  createChoiceStore<BackgroundChoice>(storage, "jovi.background", backgroundChoiceOf);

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
