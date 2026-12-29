import { useCallback, useSyncExternalStore } from "react";

/** From this width in px up the window is wide; the v4 design of the jobs table changes here too. */
const WIDE_FROM = 900;
/** Under this width in px it is a phone (B415). `features/ui/ui.css` and PageHeader use it too. */
const PHONE_UNDER = 600;

/** `atFirst`: before the window is known. */
function useMedia(query: string, atFirst: boolean): boolean {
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
    () => window.matchMedia(query).matches,
    () => atFirst,
  );
}

const useWindowUnder = (px: number) => !useMedia(`(min-width: ${px}px)`, true);

/** Whether the window is under 900 px now (B402). */
export const useNarrowWindow = (): boolean => useWindowUnder(WIDE_FROM);

/** Whether the window is as narrow as a phone now (B415). */
export const usePhoneWindow = (): boolean => useWindowUnder(PHONE_UNDER);

/** Whether the window is this high or more now (B952). */
export const useTallWindow = (px: number): boolean => useMedia(`(min-height: ${px}px)`, false);
