import { useCallback, useSyncExternalStore } from "react";

/** From this width in px up the window is wide; the v4 design of the jobs table changes here too. */
const WIDE_FROM = 900;
/** Under this width in px it is a phone (B415). `features/ui/ui.css` and PageHeader use it too. */
const PHONE_UNDER = 600;

function useWindowUnder(px: number): boolean {
  const query = `(min-width: ${px}px)`;
  const subscribe = useCallback(
    (onChange: () => void) => {
      const wide = window.matchMedia(query);
      wide.addEventListener("change", onChange);
      return () => wide.removeEventListener("change", onChange);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => !window.matchMedia(query).matches,
    () => false,
  );
}

/** Whether the window is under 900 px now (B402). */
export const useNarrowWindow = (): boolean => useWindowUnder(WIDE_FROM);

/** Whether the window is as narrow as a phone now (B415). */
export const usePhoneWindow = (): boolean => useWindowUnder(PHONE_UNDER);
