import { useEffect, useId, useRef, useState } from "react";
import { t } from "../../../i18n";
import { Icon } from "../../ui";
import { NotificationsPanel } from "./NotificationsPanel";

/** The toolbar bell (design 161:8593): opens the panel; Escape or a click outside closes it. */
export function NotificationsBell() {
  const [open, setOpen] = useState(false);
  const holder = useRef<HTMLDivElement>(null);
  const bell = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      bell.current?.focus();
    };
    const onDown = (event: MouseEvent) => {
      if (!holder.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDown);
    };
  }, [open]);
  return (
    <div ref={holder} style={{ position: "relative" }}>
      <button
        ref={bell}
        type="button"
        aria-label={t("notifications.title")}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((was) => !was)}
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          inlineSize: 40,
          blockSize: 40,
          borderRadius: "var(--radius-full)",
          border: "1px solid var(--color-separator)",
          background: "var(--color-surface)",
          color: "var(--color-ink)",
          cursor: "pointer",
        }}
      >
        <Icon name="bell" />
      </button>
      {open ? <NotificationsPanel id={panelId} onClose={() => setOpen(false)} /> : null}
    </div>
  );
}
