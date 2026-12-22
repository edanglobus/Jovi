import { Icon, type IconName } from "@jovi/ui/web";
import { t } from "../../i18n";
import { type Action, Button } from "./Button";
import { text } from "./styles";

// Section 14 banners: one look per type.
export type BannerType = "info" | "warning" | "error" | "success" | "offline";

const LOOK: Record<BannerType, { icon: IconName; background: string; color: string }> = {
  info: { icon: "info", background: "var(--color-accent-soft)", color: "var(--color-accent)" },
  warning: {
    icon: "warning",
    background: "var(--color-warning-soft)",
    color: "var(--color-warning)",
  },
  error: { icon: "warning", background: "var(--color-danger-soft)", color: "var(--color-danger)" },
  success: {
    icon: "check",
    background: "var(--color-success-soft)",
    color: "var(--color-success)",
  },
  offline: { icon: "wifi-off", background: "var(--color-soft)", color: "var(--color-ink)" },
};

export function Banner({
  type,
  title,
  body,
  action,
}: {
  type: BannerType;
  title: string;
  body: string;
  action?: Action;
}) {
  const look = LOOK[type];
  return (
    <div
      role={type === "error" || type === "offline" ? "alert" : "status"}
      style={{
        display: "flex",
        alignItems: "center",
        gap: "var(--space-md)",
        padding: "var(--space-md) var(--space-lg)",
        marginBlockEnd: "var(--space-lg)",
        borderRadius: "var(--radius-md)",
        background: look.background,
      }}
    >
      <span style={{ display: "flex", color: look.color }}>
        <Icon name={look.icon} />
      </span>
      <div style={{ flex: 1 }}>
        <p style={{ ...text("headline"), margin: 0, color: "var(--color-ink)" }}>{title}</p>
        <p style={{ ...text("subhead"), margin: 0, color: "var(--color-ink-muted)" }}>{body}</p>
      </div>
      {action ? (
        <Button onPress={action.onPress} disabled={action.disabled}>
          {action.label}
        </Button>
      ) : null}
    </div>
  );
}

/** No connection (01 Offline frame): what shows is the last saved view. */
export function OfflineBanner({ onRetry }: { onRetry: () => void }) {
  return (
    <Banner
      type="offline"
      title={t("ui.offline.title")}
      body={t("ui.offline.body")}
      action={{ label: t("ui.offline.retry"), onPress: onRetry }}
    />
  );
}
