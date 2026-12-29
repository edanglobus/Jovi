// The notices in the new look (B935, design/v4/servlex-look/21-today-colors-phone): in groups by time, each with the
// icon and color of its kind, as on the web (B916).
import { type NoticeTime, noticeGroups, noticeMark, type StepColor } from "@jovi/shared";
import type { ListRowProps } from "@jovi/ui";
import { t } from "../../i18n";
import type { InboxRow } from "./inbox";

export interface NoticePart {
  row: InboxRow;
  /** Over the first of a group. */
  title?: string;
  titleStep?: StepColor;
  time?: NoticeTime;
  isFirst: boolean;
  isLast: boolean;
}

/** Red is what just came, blue is today; older ones are calm. */
const TITLE_STEPS: Record<NoticeTime, StepColor> = {
  now: "late",
  today: "accepted",
  yesterday: "waiting",
  earlier: "waiting",
};

/** Today's look: one card of them all. */
export const onePart = (rows: readonly InboxRow[]): NoticePart[] =>
  rows.map((row, index) => ({ row, isFirst: index === 0, isLast: index === rows.length - 1 }));

export function noticeParts(rows: readonly InboxRow[], now: Date): NoticePart[] {
  const withTime = rows.map((row) => ({ row, createdAt: row.notification.createdAt }));
  return noticeGroups(withTime, now).flatMap(({ key, items }) =>
    onePart(items.map(({ row }) => row)).map((part) => ({
      ...part,
      time: key,
      ...(part.isFirst && { title: t(`notifications.${key}`), titleStep: TITLE_STEPS[key] }),
    })),
  );
}

/** Today's look has dots between the parts of a line. */
const commas = (words: string): string => words.replaceAll(" · ", ", ");

/** "Dana closed a job" over "Harbor Dental, $300, 10:35 AM". Under Yesterday the day is not said again. */
export function noticeRow(row: InboxRow, time: NoticeTime | undefined) {
  const { icon, color } = noticeMark(row.notification);
  const words = [commas(row.subtitle), time === "yesterday" ? null : row.time, row.hint];
  return {
    title: commas(row.title),
    line: words.filter(Boolean).join(", "),
    icon,
    iconColor: color,
    news: { isNew: row.unread, word: t("notifications.isNew") },
  } satisfies ListRowProps;
}
