// Puts today's drawers and dialogs over the side panel (B374), whose layer is above the page. An
// Escape pressed in here is theirs: the panel listens on the document and must not close too.
// Goes away once its last user is a `@jovi/ui/web` Dialog or Drawer (B470).
import type { ReactNode } from "react";
import { createPortal } from "react-dom";

/** Above the panel (50) and its dimmed page, with the toasts (60). */
const OVER_PANEL = 60;

export function OverPanel({
  children,
  inPlace = false,
}: {
  children: ReactNode;
  /** For the shell, which nothing covers: stays where it is, not at the end of the body. */
  inPlace?: boolean;
}) {
  const layer = (
    // biome-ignore lint/a11y/noStaticElementInteractions: stops a key on its way up, does nothing itself
    <div
      role="presentation"
      onKeyDown={(event) => {
        if (event.key === "Escape") event.stopPropagation();
      }}
      style={{ position: "relative", zIndex: OVER_PANEL, fontFamily: "var(--font-family)" }}
    >
      {children}
    </div>
  );
  return inPlace ? layer : createPortal(layer, document.body);
}
