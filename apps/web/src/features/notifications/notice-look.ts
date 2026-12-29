// The notices in the new look (B916, design/v4/servlex-look/14-web): their icon and color, and their groups by time.
// Spec: agent-os/specs/2026-12-28-1400-servlex-look
import type { ClientListedNotification, StepColor } from "@jovi/shared";
import { t } from "../../i18n";
import type { IconName } from "../ui";

type Mark = { icon: IconName; color: StepColor };

/** Orange: somebody is needed. Red: something went wrong. Blue: taken or changed. Green: done. Gray: only to know. */
const MARKS: Record<ClientListedNotification["category"], Mark> = {
  job_offer: { icon: "briefcase", color: "needsTech" },
  job_reminder: { icon: "clock", color: "waiting" },
  job_changed: { icon: "calendar", color: "accepted" },
  week_closed: { icon: "wallet", color: "done" },
  fix_answered: { icon: "message", color: "accepted" },
  offer_canceled: { icon: "x", color: "waiting" },
  job_taken: { icon: "check", color: "accepted" },
  job_not_taken: { icon: "user", color: "needsTech" },
  job_handed_back: { icon: "undo", color: "needsTech" },
  fix_requested: { icon: "message", color: "needsTech" },
  job_closed: { icon: "check", color: "done" },
  job_stuck: { icon: "clock", color: "late" },
  job_added: { icon: "plus", color: "accepted" },
  invoice_email_failed: { icon: "mail", color: "late" },
  estimate_email_failed: { icon: "mail", color: "late" },
  evening_summary: { icon: "list", color: "waiting" },
  estimate_approved: { icon: "check", color: "done" },
  estimate_declined: { icon: "x", color: "waiting" },
  new_device_login: { icon: "info", color: "waiting" },
  export_ready: { icon: "download", color: "done" },
  unknown: { icon: "bell", color: "waiting" },
};

export const markOf = ({ category }: ClientListedNotification): Mark => MARKS[category];

const HOUR_MS = 60 * 60_000;

/** The day in the browser's zone, as the rows' own dates. */
const startOfDay = (at: Date, daysBack = 0) =>
  new Date(at.getFullYear(), at.getMonth(), at.getDate() - daysBack).getTime();

export interface NoticesOfTime {
  key: "now" | "today" | "yesterday" | "earlier";
  title: string;
  items: ClientListedNotification[];
}

/** Now is the last hour. Newest first stays, and a time with none is left out. */
export function noticeGroups(
  items: readonly ClientListedNotification[],
  now: Date,
): NoticesOfTime[] {
  const keyOf = ({ createdAt }: ClientListedNotification): NoticesOfTime["key"] => {
    const at = Date.parse(createdAt);
    if (now.getTime() - at < HOUR_MS) return "now";
    if (at >= startOfDay(now)) return "today";
    return at >= startOfDay(now, 1) ? "yesterday" : "earlier";
  };
  const groups: NoticesOfTime[] = [
    { key: "now", title: t("notifications.now"), items: [] },
    { key: "today", title: t("notifications.today"), items: [] },
    { key: "yesterday", title: t("notifications.yesterday"), items: [] },
    { key: "earlier", title: t("notifications.earlier"), items: [] },
  ];
  for (const item of items) groups.find(({ key }) => key === keyOf(item))?.items.push(item);
  return groups.filter((group) => group.items.length > 0);
}
