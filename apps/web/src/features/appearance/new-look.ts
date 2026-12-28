import { isNewLookOn, newLookSetting } from "@jovi/shared";
import { useLayoutEffect, useSyncExternalStore } from "react";
import { getConfig } from "../../config";
import { getNewLookStore } from "./look-store";

/** Each person picks in their own browser, so Settings > Appearance has the box. */
export const hasNewLookChoice = (): boolean => newLookSetting(getConfig()) === "choice";

/** Which of its two pages a route shows (ADR 0028). */
export function useIsNewLook(): boolean {
  const { subscribe, choice } = getNewLookStore();
  return isNewLookOn(newLookSetting(getConfig()), useSyncExternalStore(subscribe, choice));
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
