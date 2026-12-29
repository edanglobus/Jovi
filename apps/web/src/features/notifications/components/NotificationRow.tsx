import type { ClientListedNotification } from "@jovi/shared";
import { Button, NoticeRow, type NoticeRowProps } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { AppLink } from "../../ui";
import { useNotificationRow } from "../hooks/use-notifications";

/** One notice: a dot while it is new, what happened, its job, the time; an export row adds Download (design
 * 254:12789), a row about a job opens it (B694). */
export function NotificationRow({
  item,
  time,
  mark,
  onLeave,
}: {
  item: ClientListedNotification;
  time: string;
  /** The new look: what kind it is. */
  mark?: NoticeRowProps["mark"];
  /** The row's link was pressed: the panel closes. */
  onLeave: () => void;
}) {
  const row = useNotificationRow(item);
  const open = () => {
    row.onRead();
    onLeave();
  };
  return (
    <NoticeRow
      title={row.title}
      line={row.line}
      hint={row.hint}
      time={time}
      mark={mark}
      news={item.readAt === null ? t("notifications.unread") : undefined}
      link={
        row.href === null ? undefined : (
          <AppLink href={row.href} onClick={open}>
            {row.title}
          </AppLink>
        )
      }
    >
      {row.downloadFailed ? (
        <p className="m-0 text-body-small text-status-danger">{t("notifications.fileFailed")}</p>
      ) : null}
      {row.download ? (
        <Button
          variant="secondary"
          size="sm"
          className="mt-2"
          onClick={() => row.onDownload()}
          disabled={row.downloading}
        >
          {t("notifications.download")}
        </Button>
      ) : null}
    </NoticeRow>
  );
}
