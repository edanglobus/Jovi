import {
  type ClientListedNotification,
  type NoticeMark,
  noticeGroups,
  noticeMark,
} from "@jovi/shared";
import { Button, NoticeGroup, NoticePanel, TextLink } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { useNow } from "../../ui";
import { useJobsWithoutTech, useNotifications } from "../hooks/use-notifications";
import { agoText, timeText } from "../notifications";
import { LoginsRow } from "./LoginsRow";
import { NothingNew } from "./NothingNew";
import { NotificationRow } from "./NotificationRow";

export type NotificationsPanelProps = { id: string; isNewLook: boolean; onClose: () => void };

/** The open panel under the bell: the first page of notices, newest first (design 254:12789). */
export function NotificationsPanel({ id, isNewLook, onClose }: NotificationsPanelProps) {
  const { state, items, onRetry, readAll } = useNotifications(true);
  const now = useNow();
  const withoutTech = useJobsWithoutTech(isNewLook ? items : []);
  const row = (item: ClientListedNotification, mark?: NoticeMark, needsYou = false) => (
    <NotificationRow
      key={item.id}
      item={item}
      mark={mark}
      needsYou={needsYou}
      time={(needsYou ? agoText : timeText)(item.createdAt, now)}
      onLeave={onClose}
    />
  );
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
        isNewLook ? (
          noticeGroups(items, now, withoutTech).map((group) => (
            <NoticeGroup
              key={group.key}
              title={t(`notifications.${group.key}`)}
              color={group.key === "needsYou" ? "needsTech" : undefined}
            >
              {group.key === "account" ? (
                <LoginsRow logins={group.items} now={now} onLeave={onClose} />
              ) : (
                group.items.map((item) => row(item, noticeMark(item), group.key === "needsYou"))
              )}
            </NoticeGroup>
          ))
        ) : (
          <ul className="m-0 list-none p-0">{items.map((item) => row(item))}</ul>
        )
      ) : null}
    </NoticePanel>
  );
}
