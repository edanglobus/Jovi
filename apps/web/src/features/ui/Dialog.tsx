import { type ReactNode, useEffect, useId, useRef } from "react";
import { drawerKeyDown, FOCUSABLE } from "./drawer";
import { text } from "./styles";

/** Dialog card's width in px (design calendar Tech busy). */
const DIALOG_WIDTH = 440;

/**
 * A centered check over the page (design: Tech busy), `role="alertdialog"`. Escape closes it,
 * Tab stays inside, focus goes in on open and back on close. The caller passes its buttons.
 */
export function Dialog({
  title,
  onClose,
  icon,
  children,
}: {
  title: string;
  onClose: () => void;
  /** Shown above the title in a round badge. */
  icon?: ReactNode;
  children: ReactNode;
}) {
  const titleId = useId();
  const card = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    card.current?.focus();
    return () => before?.focus();
  }, []);
  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        // The page dims under the check; no overlay token yet, so ink at 30%.
        background: "color-mix(in srgb, var(--color-ink) 30%, transparent)",
      }}
    >
      <div
        ref={card}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onKeyDown={(event) =>
          drawerKeyDown(event, onClose, () => [
            ...event.currentTarget.querySelectorAll<HTMLElement>(FOCUSABLE),
          ])
        }
        style={{
          inlineSize: DIALOG_WIDTH,
          maxInlineSize: "calc(100% - var(--space-xl) * 2)",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: "var(--space-md)",
          padding: "var(--space-xl)",
          boxSizing: "border-box",
          borderRadius: "var(--radius-lg)",
          background: "var(--color-surface)",
          textAlign: "center",
          outline: "none",
        }}
      >
        {icon ? (
          <span
            aria-hidden="true"
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              inlineSize: "var(--space-xxl)",
              blockSize: "var(--space-xxl)",
              borderRadius: "var(--radius-full)",
              background: "var(--color-warning-soft)",
              color: "var(--color-warning)",
            }}
          >
            {icon}
          </span>
        ) : null}
        <h2 id={titleId} style={{ ...text("title2"), margin: 0, color: "var(--color-ink)" }}>
          {title}
        </h2>
        {children}
      </div>
    </div>
  );
}
