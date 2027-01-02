// The look, the clock, the background and the new look's switch this phone keeps: plain words, nothing personal, so sign out leaves
// them. In secure-store because the app has it and it answers at once, before the first paint.
import {
  type BackgroundChoice,
  backgroundChoiceOf,
  createChoiceStore,
  createClockStore,
  type KeptWords,
  type LookChoice,
  lookChoiceOf,
  type NewLookPick,
  newLookPickOf,
} from "@jovi/shared";
import * as SecureStore from "expo-secure-store";
import { useSyncExternalStore } from "react";

const phone: KeptWords = {
  getItem: (key) => SecureStore.getItem(key),
  setItem: (key, word) =>
    SecureStore.setItem(key, word, {
      // Readable when a notification starts the app on a locked phone.
      keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK,
    }),
};

export const lookStore = createChoiceStore<LookChoice>(phone, "jovi.look", lookChoiceOf);
export const backgroundStore = createChoiceStore<BackgroundChoice>(
  phone,
  "jovi.background",
  backgroundChoiceOf,
);
export const newLookStore = createChoiceStore<NewLookPick>(phone, "jovi.new-look", newLookPickOf);

/** Made as the app starts, so the first times are in the saved clock (B1040). */
export const clockStore = createClockStore(phone);

const useChoice = <T extends string>(store: {
  subscribe: (listener: () => void) => () => void;
  choice: () => T;
}): T => useSyncExternalStore(store.subscribe, store.choice, store.choice);

export const useLookChoice = () => useChoice(lookStore);
export const useBackgroundChoice = () => useChoice(backgroundStore);
export const useClockChoice = () => useChoice(clockStore);
export const useNewLookPick = () => useChoice(newLookStore);
