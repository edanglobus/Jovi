import { type ClientListedNotification, noticeMark } from "@jovi/shared";
import { NoticeRow } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { AppLink } from "../../ui";
import { useReadLogins } from "../hooks/use-notifications";
import { loginsRow } from "../notifications";

/** Every log in on another device as one row, which opens My account (B958). */
export function LoginsRow({
  logins,
  now,
  onLeave,
}: {
  logins: readonly ClientListedNotification[];
  now: Date;
  onLeave: () => void;
}) {
  const readAll = useReadLogins(logins);
  const row = loginsRow(logins, now);
  if (!row) return null;
  const { title, line, time, isNew } = row;
  const open = () => {
    readAll();
    onLeave();
  };
  return (
    <NoticeRow
      {...{ title, line, time }}
      mark={noticeMark({ category: "new_device_login" })}
      news={isNew ? t("notifications.unread") : undefined}
      link={
        <AppLink href="/settings/account" onClick={open}>
          {title}
        </AppLink>
      }
    />
  );
}
