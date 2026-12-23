// Where the focus goes when a page's panel closes (B469). A person and their job are two panels in one
// place, so what opened the first is gone when the second closes: the page remembers the pressed row.
import { useEffect, useRef } from "react";

export function useReturnFocus(openId: string | null) {
  const row = useRef<{ id: string; element: Element | null } | null>(null);
  const isClosing = useRef(false);
  useEffect(() => {
    if (openId !== null) isClosing.current = false;
  }, [openId]);
  return {
    /** Call as a row is pressed: it has the focus then. */
    remember: (id: string) => {
      row.current = { id, element: document.activeElement };
    },
    /** Call as the whole panel closes. */
    closing: () => {
      isClosing.current = row.current?.id === openId;
    },
    /** For `Drawer`: null while one panel takes another's place, so the focus stays inside. */
    returnTo: (): HTMLElement | null => {
      const element = isClosing.current ? row.current?.element : null;
      return element instanceof HTMLElement && element.isConnected && element !== document.body
        ? element
        : null;
    },
  };
}
