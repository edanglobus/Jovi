// Where the focus goes when a dialog over a side panel closes: back to what opened it, or to the
// panel when that is off or gone. Call it in a component that is there only while the dialog is open.
import { openDrawer } from "@jovi/ui/web";
import { useState } from "react";

const canTakeFocus = (opener: Element | null) =>
  opener !== null &&
  opener !== document.body &&
  opener.isConnected &&
  !(opener as HTMLButtonElement).disabled;

export function useOpenerFocus() {
  const [opener] = useState(() => document.activeElement);
  // Null leaves it to the dialog. A menu closes with the press; the dialog then finds its button.
  return (): HTMLElement | null =>
    canTakeFocus(opener) || opener?.closest('[role="menu"]') ? null : openDrawer();
}
