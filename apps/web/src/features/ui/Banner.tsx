import { Button, Icon, type IconName } from "@jovi/ui/web";
import { t } from "../../i18n";
import type { Action } from "./Button";

// Section 14 banners: one look per type, its colors in ui.css.
export type BannerType = "info" | "warning" | "error" | "success" | "offline";

const ICON: Record<BannerType, IconName> = {
  info: "info",
  warning: "warning",
  error: "warning",
  success: "check",
  offline: "wifi-off",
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
  return (
    <div
      role={type === "error" || type === "offline" ? "alert" : "status"}
      className="banner"
      data-type={type}
    >
      <Icon name={ICON[type]} />
      <div className="banner-words">
        <p className="banner-title">{title}</p>
        <p>{body}</p>
      </div>
      {action ? (
        <Button
          variant="secondary"
          size="sm"
          onClick={action.onPress}
          {...(action.disabled !== undefined && { disabled: action.disabled })}
        >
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
