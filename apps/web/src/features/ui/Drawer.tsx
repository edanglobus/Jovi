import { Icon } from "@jovi/ui/web";
import { type ReactNode, type RefObject, useEffect, useId, useRef } from "react";
import { t } from "../../i18n";
import { drawerKeyDown, FOCUSABLE } from "./drawer";
import { DRAWER_WIDTH } from "./layout";
import { text } from "./styles";

type DrawerProps = {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  /** A short line above the title (design: the job's status). */
  eyebrow?: ReactNode;
};

/** Side panel at the inline end (Figma Drawer); replaces the phone's bottom sheets. */
export function Drawer({ open, ...props }: DrawerProps) {
  const titleId = useId();
  const panel = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  useEffect(() => {
    // Focus goes into the drawer on open and back where it was on close.
    if (!open) return;
    opener.current = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    return () => opener.current?.focus();
  }, [open]);
  // Another row picked beside the open drawer (B345): the focus goes in again, and back to that row.
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new title is another thing shown
  useEffect(() => {
    const at = document.activeElement as HTMLElement | null;
    if (!open || !at || at === document.body || panel.current?.contains(at)) return;
    opener.current = at;
    panel.current?.focus();
  }, [open, props.title]);
  if (!open) return null;
  return <DrawerPanel {...props} titleId={titleId} panel={panel} />;
}

/** The open drawer without hooks, so tests can press its keys and buttons. */
export function DrawerPanel({
  title,
  onClose,
  children,
  footer,
  eyebrow,
  titleId,
  panel,
}: Omit<DrawerProps, "open"> & { titleId: string; panel?: RefObject<HTMLDivElement | null> }) {
  return (
    <div
      ref={panel}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      tabIndex={-1}
      onKeyDown={(event) =>
        drawerKeyDown(event, onClose, () => [
          ...event.currentTarget.querySelectorAll<HTMLElement>(FOCUSABLE),
        ])
      }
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
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-xs)" }}>
          {eyebrow}
          <h2 id={titleId} style={{ ...text("title2"), margin: 0, color: "var(--color-ink)" }}>
            {title}
          </h2>
        </div>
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
            flexWrap: "wrap",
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
