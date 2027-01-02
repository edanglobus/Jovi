// The notices in the new look (B935, design/v4/servlex-look/21-today-colors-phone): in groups by time, each with the
// icon and color of its kind, as on the web (B916).
import { type NoticeGroupKey, noticeGroups, noticeMark, type StepColor } from "@jovi/shared";
import type { ListRowProps } from "@jovi/ui";
import { t } from "../../i18n";
import type { InboxRow } from "./inbox";

export interface NoticePart {
  row: InboxRow;
  /** Over the first of a group. */
  title?: string;
  titleStep?: StepColor;
  time?: NoticeGroupKey;
  isFirst: boolean;
  isLast: boolean;
}

/** Orange still needs the owner, blue is today; older ones are calm. */
const TITLE_STEPS: Record<NoticeGroupKey, StepColor> = {
  needsYou: "needsTech",
  today: "accepted",
  yesterday: "waiting",
  earlier: "waiting",
  account: "waiting",
};

/** Today's look: one card of them all. */
export const onePart = (rows: readonly InboxRow[]): NoticePart[] =>
  rows.map((row, index) => ({ row, isFirst: index === 0, isLast: index === rows.length - 1 }));

/** In their groups, each with its title over the first; the log ins are one row (B958). */
export function noticeParts(
  rows: readonly InboxRow[],
  now: Date,
  withoutTech: readonly string[] = [],
): NoticePart[] {
  const notices = rows.map((row) => {
    const { category, jobId, businessId, createdAt } = row.notification;
    return { row, category, jobId, businessId, createdAt };
  });
  return noticeGroups(notices, now, withoutTech).flatMap(({ key, items }) => {
    const inGroup = items.map(({ row }) => row);
    return onePart(key === "account" ? loginsRow(inGroup) : inGroup).map((part) => ({
      ...part,
      time: key,
      ...(part.isFirst && { title: t(`notifications.${key}`), titleStep: TITLE_STEPS[key] }),
    }));
  });
}

/** The newest stands for all of them. */
function loginsRow(logins: readonly InboxRow[]): InboxRow[] {
  const [last] = logins;
  if (!last) return [];
  const line = logins.length > 1 ? "notifications.loginsLine" : "notifications.loginLine";
  return [
    {
      ...last,
      title: t("notifications.logins", { count: logins.length }),
      subtitle: t(line, { time: last.time }),
      unread: logins.some(({ unread }) => unread),
      logins: logins.filter(({ unread }) => unread).map(({ id }) => id),
    },
  ];
}

/** "Dana closed a job" over "Harbor Dental, $300", when it came at the end (B1016); beside Assign it is in the line.
 * Under Yesterday the day is not said again. */
export function noticeRow(row: InboxRow, time: NoticeGroupKey | undefined) {
  const { icon, color } = noticeMark(row.notification);
  const came = time === "yesterday" || row.logins ? undefined : row.time;
  const hasButton = time === "needsYou";
  const words = [row.subtitle, hasButton ? came : null, row.hint];
  return {
    title: row.title,
    line: words.filter(Boolean).join(", "),
    ...(came && !hasButton && { when: came }),
    icon,
    iconColor: color,
    // Assign stands at the end of one that needs the owner.
    news: { isNew: row.unread && !hasButton, word: t("notifications.isNew") },
  } satisfies ListRowProps;
}
