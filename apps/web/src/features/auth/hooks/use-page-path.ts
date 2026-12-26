import { useRouterState } from "@tanstack/react-router";

/**
 * The page on screen, not the address: that one is already the next page while this one still
 * shows, and would mount an owner page signed out for a moment, reads and all (B390).
 */
export const usePagePath = (): string =>
  useRouterState({
    select: (state) => state.matches.at(-1)?.pathname ?? state.location.pathname,
  });
