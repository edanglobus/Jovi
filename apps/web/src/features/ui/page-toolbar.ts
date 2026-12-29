import { createContext, type ReactNode, useLayoutEffect } from "react";

// The shell owns New job and the bell; the page's own PageHeader draws them on its title line (design
// v4 327:2679), since a feature may not import the shell. A page with no PageHeader never claims
// them, so the shell keeps its own line and they never go missing. Null on a phone and in no shell.
interface Slot {
  toolbar: ReactNode;
  /** It is only the bell, beside the title (a phone's window with the bar at its foot, B950). */
  isCorner?: boolean;
  /** Says a header draws the toolbar; the answer gives it back. */
  claim: () => () => void;
}

const PageToolbarContext = createContext<Slot | null>(null);

export const PageToolbar = PageToolbarContext.Provider;
export const PageToolbarSlot = PageToolbarContext.Consumer;

/** Claims the toolbar while mounted. A layout effect: the shell's own line goes before the first paint. */
export function useClaim(claim: () => () => void): void {
  useLayoutEffect(() => claim(), [claim]);
}
