// The notices in the new look, on the web (B916) and the phone (B935): their icon and color, and their groups by time.
// Spec: agent-os/specs/2026-12-28-1400-servlex-look
import type { ClientListedNotification } from "./contract/messaging";
import type { StepColor } from "./job-steps";

/** Names in the icons of `@jovi/ui`. */
type NoticeIcon =
  | "bell"
  | "briefcase"
  | "calendar"
  | "check"
  | "clock"
  | "download"
  | "info"
  | "list"
  | "mail"
  | "message"
  | "plus"
  | "undo"
  | "user"
  | "wallet"
  | "x";
export type NoticeMark = { icon: NoticeIcon; color: StepColor };

/** Orange: somebody is needed. Red: something went wrong. Blue: taken or changed. Green: done. Gray: only to know. */
const MARKS: Record<ClientListedNotification["category"], NoticeMark> = {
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

export const noticeMark = ({ category }: Pick<ClientListedNotification, "category">): NoticeMark =>
  MARKS[category];

const HOUR_MS = 60 * 60_000;

/** The day in the device's zone, as the rows' own dates. */
const startOfDay = (at: Date, daysBack = 0) =>
  new Date(at.getFullYear(), at.getMonth(), at.getDate() - daysBack).getTime();

/** Both apps spread these into their `en.ts`. */
export const noticeTimeTexts = {
  "notifications.now": "Now",
  "notifications.today": "Today",
  "notifications.yesterday": "Yesterday",
  "notifications.earlier": "Earlier",
} as const;

const TIMES = ["now", "today", "yesterday", "earlier"] as const;
export type NoticeTime = (typeof TIMES)[number];

/** Now is the last hour. The order stays, and a time with none is left out. */
export function noticeGroups<Notice extends { createdAt: string }>(
  items: readonly Notice[],
  now: Date,
): { key: NoticeTime; titleKey: `notifications.${NoticeTime}`; items: Notice[] }[] {
  const keyOf = ({ createdAt }: Notice): NoticeTime => {
    const at = Date.parse(createdAt);
    if (now.getTime() - at < HOUR_MS) return "now";
    if (at >= startOfDay(now)) return "today";
    return at >= startOfDay(now, 1) ? "yesterday" : "earlier";
  };
  return TIMES.map((key) => ({
    key,
    titleKey: `notifications.${key}` as const,
    items: items.filter((item) => keyOf(item) === key),
  })).filter((group) => group.items.length > 0);
}
