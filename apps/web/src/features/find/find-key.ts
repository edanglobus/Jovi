// The keys that open Find: Command and K on a Mac, Ctrl and K elsewhere.
import { useEffect } from "react";
import { t } from "../../i18n";

const isMac = () => /Mac|iPhone|iPad/.test(navigator.userAgent);

/** As the sidebar shows them, and as a screen reader says them. */
export const findKeys = () =>
  isMac()
    ? { keys: t("find.keysMac"), keyShortcuts: "Meta+K" }
    : { keys: t("find.keys"), keyShortcuts: "Control+K" };

/** Something is open over the page: the keys must not put Find on top of it. */
const isCovered = () => document.querySelector('[aria-modal="true"]') !== null;

function isFindKey({ metaKey, ctrlKey, altKey, shiftKey, key }: KeyboardEvent): boolean {
  const isHeld = isMac() ? metaKey && !ctrlKey : ctrlKey && !metaKey;
  return isHeld && !altKey && !shiftKey && key.toLowerCase() === "k";
}

/** `toggle` on the keys, while `isOn`. With Find open they close it. */
export function useFindKey(isOn: boolean, isOpen: boolean, toggle: (isOpen: boolean) => void) {
  useEffect(() => {
    if (!isOn) return;
    const onKey = (event: KeyboardEvent) => {
      if (!isFindKey(event)) return;
      if (!isOpen && isCovered()) return;
      // Else the browser goes to its own search.
      event.preventDefault();
      if (!event.repeat) toggle(!isOpen);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [isOn, isOpen, toggle]);
}
