import { Button } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { muted, text, useNow } from "../../ui";
import { useNotifications } from "../hooks/use-notifications";
import { timeText } from "../notifications";
import { NotificationRow } from "./NotificationRow";

/** The open panel under the bell: the first page of notices, newest first (design 254:12789). */
export function NotificationsPanel({ id, onClose }: { id: string; onClose: () => void }) {
  const { state, items, onRetry } = useNotifications(true);
  const now = useNow();
  return (
    <div
      id={id}
      role="dialog"
      aria-label={t("notifications.title")}
      style={{
        position: "absolute",
        insetBlockStart: "calc(100% + var(--space-sm))",
        insetInlineEnd: 0,
        zIndex: 10,
        // 380, or a phone's width less the page's padding (B416).
        inlineSize: "min(380px, calc(100vw - var(--space-lg) * 2))",
        maxBlockSize: "70vh",
        overflowY: "auto",
        borderRadius: "var(--radius-lg)",
        border: "1px solid var(--color-separator)",
        background: "var(--color-surface)",
      }}
    >
      <p style={{ ...text("title2"), margin: 0, padding: "var(--space-lg)" }}>
        {t("notifications.title")}
      </p>
      {state === "loading" ? (
        <p style={{ ...muted, padding: "var(--space-lg)" }}>{t("notifications.loading")}</p>
      ) : null}
      {state === "empty" ? (
        <p style={{ ...muted, padding: "var(--space-lg)" }}>{t("notifications.empty")}</p>
      ) : null}
      {state === "error" ? (
        <div style={{ padding: "var(--space-lg)" }}>
          <p style={{ ...muted, marginBlockEnd: "var(--space-md)" }}>{t("notifications.failed")}</p>
          <Button variant="secondary" size="sm" onClick={() => onRetry()}>
            {t("ui.error.retry")}
          </Button>
        </div>
      ) : null}
      {state === "ready" ? (
        <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
          {items.map((item) => (
            <NotificationRow
              key={item.id}
              item={item}
              time={timeText(item.createdAt, now)}
              onLeave={onClose}
            />
          ))}
        </ul>
      ) : null}
    </div>
  );
}
