import { useSyncExternalStore } from "react";

/** From this width in px up the window is wide; the v4 design of the jobs table changes here too. */
const WIDE_FROM = 900;
const WIDE_QUERY = `(min-width: ${WIDE_FROM}px)`;

const subscribe = (onChange: () => void) => {
  const wide = window.matchMedia(WIDE_QUERY);
  wide.addEventListener("change", onChange);
  return () => wide.removeEventListener("change", onChange);
};

/** Whether the window is under 900 px now (B402). */
export const useNarrowWindow = (): boolean =>
  useSyncExternalStore(
    subscribe,
    () => !window.matchMedia(WIDE_QUERY).matches,
    () => false,
  );
