// Whether the page is still open when a slow save answers. Closed, the person may have signed out, so
// nothing of the business may be written to the cache.
import { useEffect, useRef } from "react";

export function useIsOpen() {
  const isOpen = useRef(true);
  useEffect(() => {
    isOpen.current = true;
    return () => {
      isOpen.current = false;
    };
  }, []);
  return isOpen;
}
