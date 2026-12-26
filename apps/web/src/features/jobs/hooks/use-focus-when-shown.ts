// The focus follows a button that comes back in the place of the one that was pressed (B296, B789), unless
// the person has moved on by then.
import { useEffect, useRef } from "react";

/** Put the ref around the button. */
export function useFocusWhenShown(isShown: boolean) {
  const around = useRef<HTMLSpanElement>(null);
  const wasShown = useRef(isShown);
  useEffect(() => {
    const button = around.current?.querySelector("button");
    // The pressed button is gone, so the focus is on what is around this one.
    if (!wasShown.current && isShown && button && document.activeElement?.contains(button)) {
      button.focus();
    }
    wasShown.current = isShown;
  }, [isShown]);
  return around;
}
