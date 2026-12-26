import { useLayoutEffect, useSyncExternalStore } from "react";
import { getLookStore } from "./look-store";

/** Writes the look on `<html>` before the paint. `isLightPage`: this page is light in every look. */
export function useLookOnPage(isLightPage: boolean): void {
  const { look, subscribe } = getLookStore();
  const picked = useSyncExternalStore(subscribe, look);
  const shown = isLightPage ? "light" : picked;
  useLayoutEffect(() => {
    const page = document.documentElement;
    page.dataset.look = shown;
    // The log out card has no router around it, and it is light (B442).
    return () => {
      page.dataset.look = "light";
    };
  }, [shown]);
}
