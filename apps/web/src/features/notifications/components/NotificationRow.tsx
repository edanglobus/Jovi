import type { ClientListedNotification } from "@jovi/shared";
import { Button } from "@jovi/ui/web";
import type { CSSProperties } from "react";
import { t } from "../../../i18n";
import { AppLink, muted, text } from "../../ui";
import { useNotificationRow } from "../hooks/use-notifications";

const dot = (background: string): CSSProperties => ({
  flexShrink: 0,
  inlineSize: 8,
  blockSize: 8,
  marginBlockStart: "var(--space-sm)",
  borderRadius: "var(--radius-full)",
  background,
});

const linkLook: CSSProperties = { display: "block", color: "inherit", textDecoration: "none" };

/** One notice: unread dot, title, its line, time; an export row adds Download (design 254:12789), a job a
 * tech added opens it (B438). */
export function NotificationRow({
  item,
  time,
  onLeave,
}: {
  item: ClientListedNotification;
  time: string;
  /** The row's link was pressed: the panel closes. */
  onLeave: () => void;
}) {
  const row = useNotificationRow(item);
  const words = (
    <>
      <p style={{ ...text("headline"), margin: 0 }}>{row.title}</p>
      {row.line ? <p style={muted}>{row.line}</p> : null}
      {row.hint ? <p style={muted}>{row.hint}</p> : null}
    </>
  );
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
        {row.href === null ? (
          words
        ) : (
          <AppLink
            href={row.href}
            style={linkLook}
            onClick={() => {
              row.onRead();
              onLeave();
            }}
          >
            {words}
          </AppLink>
        )}
        {row.downloadFailed ? (
          <p style={{ ...muted, color: "var(--color-danger)" }}>{t("notifications.fileFailed")}</p>
        ) : null}
        {row.download ? (
          <div style={{ marginBlockStart: "var(--space-sm)" }}>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => row.onDownload()}
              disabled={row.downloading}
            >
              {t("notifications.download")}
            </Button>
          </div>
        ) : null}
      </div>
      <span style={{ ...muted, flexShrink: 0 }}>{time}</span>
    </li>
  );
}
