import type { ClientListedNotification } from "@jovi/shared";
import type { CSSProperties } from "react";
import { t } from "../../../i18n";
import { Button, muted, text } from "../../ui";
import { useNotificationRow } from "../hooks/use-notifications";

const dot = (background: string): CSSProperties => ({
  flexShrink: 0,
  inlineSize: 8,
  blockSize: 8,
  marginBlockStart: "var(--space-sm)",
  borderRadius: "var(--radius-full)",
  background,
});

/** One notice: unread dot, title, its line, time; an export row adds Download (design 254:12789). */
export function NotificationRow({ item, time }: { item: ClientListedNotification; time: string }) {
  const row = useNotificationRow(item);
  return (
    <li
      style={{
        display: "flex",
        alignItems: "flex-start",
        gap: "var(--space-md)",
        padding: "var(--space-md) var(--space-lg)",
        borderBlockEnd: "1px solid var(--color-separator)",
      }}
    >
      {item.readAt === null ? (
        <span
          role="img"
          aria-label={t("notifications.unread")}
          style={dot("var(--color-accent)")}
        />
      ) : (
        <span style={dot("transparent")} />
      )}
      <div style={{ flex: 1, minInlineSize: 0 }}>
        <p style={{ ...text("headline"), margin: 0 }}>{row.title}</p>
        {row.line ? <p style={muted}>{row.line}</p> : null}
        {row.downloadFailed ? (
          <p style={{ ...muted, color: "var(--color-danger)" }}>{t("notifications.fileFailed")}</p>
        ) : null}
        {row.download ? (
          <div style={{ marginBlockStart: "var(--space-sm)" }}>
            <Button variant="ghost" onPress={row.onDownload} disabled={row.downloading}>
              {t("notifications.download")}
            </Button>
          </div>
        ) : null}
      </div>
      <span style={{ ...muted, flexShrink: 0 }}>{time}</span>
    </li>
  );
}
