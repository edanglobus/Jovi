import { type RefObject, useEffect, useRef } from "react";

/**
 * Once nothing runs and no check is open, the focus goes back to what was pressed, or to the page's
 * title when that is gone (B336). `toTitle`: a press before this page drew it, so it starts there. `page`: the
 * root when the page has one already.
 */
export function useFocusBack(
  settled: boolean,
  toTitle = false,
  page: RefObject<HTMLDivElement | null> | null = null,
) {
  const own = useRef<HTMLDivElement>(null);
  const root = page ?? own;
  const pressed = useRef<Element | "title" | null>(toTitle ? "title" : null);
  useEffect(() => {
    if (!settled || !pressed.current) return;
    // The dialog gives the focus back in a microtask of its own: this one has the last word.
    const timer = setTimeout(() => {
      const from = pressed.current;
      pressed.current = null;
      if (from instanceof HTMLElement && from.isConnected) {
        if (document.activeElement === document.body) from.focus();
        return;
      }
      const title = root.current?.querySelector("h1");
      if (!title) return;
      title.tabIndex = -1;
      title.focus();
    }, 0);
    return () => clearTimeout(timer);
  });
  return {
    root,
    /** Call as a button is pressed: it has the focus then. */
    remember: () => {
      const { activeElement } = document;
      pressed.current = activeElement === document.body ? null : activeElement;
    },
  };
}
