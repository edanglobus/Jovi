import { NoticeBell } from "@jovi/ui/web";
import { useEffect, useId, useRef, useState } from "react";
import { t } from "../../../i18n";
import { useUnread } from "../hooks/use-notifications";
import { NotificationsPanel } from "./NotificationsPanel";

/** The toolbar bell (design 161:8593): opens the panel; Escape or a click outside closes it. */
export function NotificationsBell({ isNewLook = false }: { isNewLook?: boolean }) {
  const [open, setOpen] = useState(false);
  const unread = useUnread();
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
    <div ref={holder} className="relative">
      <NoticeBell
        ref={bell}
        label={t("notifications.title")}
        news={
          unread > 0
            ? { count: unread, words: t("notifications.news", { count: unread }) }
            : undefined
        }
        panelId={open ? panelId : undefined}
        onPress={() => setOpen((was) => !was)}
      />
      {open ? (
        <NotificationsPanel id={panelId} isNewLook={isNewLook} onClose={() => setOpen(false)} />
      ) : null}
    </div>
  );
}
