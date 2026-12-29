import {
  createChoiceStore,
  isNewLookOn,
  type KeptWords,
  type NewLookPick,
  newLookPickOf,
  newLookSetting,
} from "@jovi/shared";
import { useLayoutEffect, useSyncExternalStore } from "react";
import { getConfig } from "../../config";

// Read at call time: a browser that blocks storage throws on the name itself.
export const browserStorage: KeptWords = {
  getItem: (key) => localStorage.getItem(key),
  setItem: (key, value) => localStorage.setItem(key, value),
};

let store: ReturnType<typeof createChoiceStore<NewLookPick>> | undefined;

/** This page's one store of the new look's switch, made on the first ask. */
export function getNewLookStore() {
  store ??= createChoiceStore<NewLookPick>(browserStorage, "jovi.new-look", newLookPickOf);
  return store;
}

/** Each person picks in their own browser, so Settings > Appearance has the box. */
export const hasNewLookChoice = (): boolean => newLookSetting(getConfig()) === "choice";

/** Which of its two pages a route shows (ADR 0028). */
export function useIsNewLook(): boolean {
  const { subscribe, choice } = getNewLookStore();
  return isNewLookOn(newLookSetting(getConfig()), useSyncExternalStore(subscribe, choice, choice));
}

/** Writes it on `<html>`, for the styles, and keeps it for the next first paint (`public/look.js`). */
export function useNewLookOnPage(): void {
  const isNew = useIsNewLook();
  useLayoutEffect(() => {
    const shown = isNew ? "on" : "off";
    document.documentElement.dataset.newLook = shown;
    try {
      localStorage.setItem("jovi.new-look-shown", shown);
    } catch {
      // Blocked or full: the page color can change once while the page opens.
    }
  }, [isNew]);
}
