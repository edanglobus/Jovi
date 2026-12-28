import { Button, NoticePanel, TextLink } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { useNow } from "../../ui";
import { useNotifications } from "../hooks/use-notifications";
import { timeText } from "../notifications";
import { NothingNew } from "./NothingNew";
import { NotificationRow } from "./NotificationRow";

/** The open panel under the bell: the first page of notices, newest first (design 254:12789). */
export function NotificationsPanel({ id, onClose }: { id: string; onClose: () => void }) {
  const { state, items, onRetry, readAll } = useNotifications(true);
  const now = useNow();
  return (
    <NoticePanel
      id={id}
      title={t("notifications.title")}
      close={{ label: t("notifications.close"), onClose }}
      action={
        readAll ? <TextLink onClick={readAll}>{t("notifications.readAll")}</TextLink> : undefined
      }
    >
      {state === "loading" ? (
        <p className="m-0 p-4 text-body-small text-text-secondary">{t("notifications.loading")}</p>
      ) : null}
      {state === "empty" ? <NothingNew /> : null}
      {state === "error" ? (
        <div className="flex flex-col items-start gap-3 p-4">
          <p className="m-0 text-body-small text-text-secondary">{t("notifications.failed")}</p>
          <Button variant="secondary" size="sm" onClick={() => onRetry()}>
            {t("ui.error.retry")}
          </Button>
        </div>
      ) : null}
      {state === "ready" ? (
        <ul className="m-0 list-none p-0">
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
    </NoticePanel>
  );
}
