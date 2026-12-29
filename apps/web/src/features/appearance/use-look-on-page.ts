import { useLayoutEffect, useSyncExternalStore } from "react";
import { useIsNewLook } from "../new-look";
import { getBackgroundStore, getLookStore } from "./look-store";

/**
 * Writes the look and the background on `<html>` before the paint. `isLightPage`: this page is light
 * and clean whatever was chosen.
 */
export function useLookOnPage(isLightPage: boolean): void {
  const lookStore = getLookStore();
  const backgroundStore = getBackgroundStore();
  const pickedLook = useSyncExternalStore(lookStore.subscribe, lookStore.look);
  const pickedBackground = useSyncExternalStore(backgroundStore.subscribe, backgroundStore.choice);
  const look = isLightPage ? "light" : pickedLook;
  // The new look has its own page color; a background the person picked stays (ADR 0028).
  const isNewLook = useIsNewLook();
  const chosen = isNewLook && pickedBackground === "clean" ? "servlex" : pickedBackground;
  const background = isLightPage ? "clean" : chosen;
  useLayoutEffect(() => {
    const page = document.documentElement;
    Object.assign(page.dataset, { look, background });
    // The log out card has no router around it, and it is light and clean (B442).
    return () => {
      Object.assign(page.dataset, { look: "light", background: "clean" });
    };
  }, [look, background]);
}
