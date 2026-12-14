import { type ReactNode, useEffect, useId, useRef } from "react";
import { t } from "../../i18n";
import { drawerKeyDown } from "./drawer";
import { Icon } from "./Icon";
import { DRAWER_WIDTH } from "./layout";
import { text } from "./styles";

/** Side panel at the inline end (Figma Drawer); replaces the phone's bottom sheets. */
export function Drawer({
  open,
  title,
  onClose,
  children,
  footer,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const titleId = useId();
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Focus goes into the drawer on open and back where it was on close.
    if (!open) return;
    const before = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    return () => before?.focus();
  }, [open]);
  if (!open) return null;
  return (
    <div
      ref={panel}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      tabIndex={-1}
      onKeyDown={(event) => drawerKeyDown(event, onClose)}
      style={{
        position: "fixed",
        insetBlock: 0,
        insetInlineEnd: 0,
        inlineSize: DRAWER_WIDTH,
        maxInlineSize: "100%",
        display: "flex",
        flexDirection: "column",
        background: "var(--color-surface)",
        borderInlineStart: "1px solid var(--color-separator)",
        outline: "none",
      }}
    >
      <header
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "var(--space-lg) var(--space-xl)",
          borderBlockEnd: "1px solid var(--color-separator)",
        }}
      >
        <h2 id={titleId} style={{ ...text("title2"), margin: 0, color: "var(--color-ink)" }}>
          {title}
        </h2>
        <button
          type="button"
          aria-label={t("ui.close")}
          onClick={onClose}
          style={{
            display: "flex",
            padding: "var(--space-xs)",
            borderRadius: "var(--radius-sm)",
            border: "none",
            background: "var(--color-accent-soft)",
            color: "var(--color-accent)",
            cursor: "pointer",
          }}
        >
          <Icon name="x" size={16} />
        </button>
      </header>
      <div style={{ flex: 1, overflow: "auto", padding: "var(--space-xl)" }}>{children}</div>
      {footer ? (
        <footer
          style={{
            display: "flex",
            justifyContent: "flex-end",
            gap: "var(--space-sm)",
            padding: "var(--space-lg) var(--space-xl)",
            borderBlockStart: "1px solid var(--color-separator)",
          }}
        >
          {footer}
        </footer>
      ) : null}
    </div>
  );
}
