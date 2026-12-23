// Puts the old dialogs and the photo over the side panel (B374), whose layer is above the page. An
// Escape pressed in here is theirs: the panel listens on the document and must not close too.
// Goes away once its last user is a `@jovi/ui/web` Dialog (part 2 of B470).
import type { ReactNode } from "react";
import { createPortal } from "react-dom";

/** Above the panel (50) and its dimmed page, with the toasts (60). */
const OVER_PANEL = 60;

export function OverPanel({ children }: { children: ReactNode }) {
  return createPortal(
    // biome-ignore lint/a11y/noStaticElementInteractions: stops a key on its way up, does nothing itself
    <div
      role="presentation"
      onKeyDown={(event) => {
        if (event.key === "Escape") event.stopPropagation();
      }}
      style={{ position: "relative", zIndex: OVER_PANEL, fontFamily: "var(--font-family)" }}
    >
      {children}
    </div>,
    document.body,
  );
}
