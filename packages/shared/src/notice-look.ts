// The notices in the new look, on the web (B916) and the phone (B935): their icon and color, and their groups by time.
// Spec: agent-os/specs/2026-12-28-1400-servlex-look

import type { JobsTableRow } from "./contract/jobs";
import type { ClientListedNotification } from "./contract/messaging";
import type { StepColor } from "./job-steps";
import type { BusinessActions } from "./permissions";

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

/** The day in the device's zone, as the rows' own dates. */
const startOfDay = (at: Date, daysBack = 0) =>
  new Date(at.getFullYear(), at.getMonth(), at.getDate() - daysBack).getTime();

/** Both apps spread these into their `en.ts`. */
export const noticeGroupTexts = {
  "notifications.needsYou": "Needs you",
  "notifications.today": "Today",
  "notifications.yesterday": "Yesterday",
  "notifications.earlier": "Earlier",
  "notifications.account": "Your account",
  "notifications.assign": "Assign",
  "notifications.logins": { one: "New log in", other: "{count} new log ins" },
} as const;

const GROUPS = ["needsYou", "today", "yesterday", "earlier", "account"] as const;
export type NoticeGroupKey = (typeof GROUPS)[number];

type Grouped = Pick<ClientListedNotification, "category" | "jobId" | "businessId" | "createdAt">;

/** Nobody has the job they tell of. */
const asksForTech = ({ category }: Pick<Grouped, "category">) =>
  category === "job_not_taken" || category === "job_handed_back";

const MOST_ASKED = 100;

/** Whose jobs to ask about: a notice says what happened, not how the job is now. */
export const businessesToAsk = (items: readonly Grouped[], businesses: BusinessActions): string[] =>
  [...new Set(items.filter(asksForTech).map(({ businessId }) => businessId))].filter((id) => {
    const actions = businesses[id] ?? [];
    return actions.includes("job.view_all") && actions.includes("job.assign");
  });

export const noTechAsk = (businessId: string) => ({
  businessId,
  needsYou: true as const,
  limit: MOST_ASKED,
});
/** Of that answer: nobody has them and nobody was asked. The newest notice of each needs the owner. */
export const jobsWithoutTech = ({ items }: { items: readonly JobsTableRow[] }): string[] =>
  items.filter(({ status }) => status === "new").map(({ id }) => id);

/**
 * What still needs the owner first, then by day, and log ins at the end (B958). The order stays, and a group with none
 * is left out.
 */
export function noticeGroups<Notice extends Grouped>(
  items: readonly Notice[],
  now: Date,
  withoutTech: readonly string[] = [],
): { key: NoticeGroupKey; items: Notice[] }[] {
  const told = new Set<string>();
  const needsYou = (notice: Notice) => {
    const { jobId } = notice;
    if (!jobId || told.has(jobId) || !asksForTech(notice)) return false;
    told.add(jobId);
    return withoutTech.includes(jobId);
  };
  const keyOf = (notice: Notice): NoticeGroupKey => {
    if (notice.category === "new_device_login") return "account";
    if (needsYou(notice)) return "needsYou";
    const at = Date.parse(notice.createdAt);
    if (at >= startOfDay(now)) return "today";
    return at >= startOfDay(now, 1) ? "yesterday" : "earlier";
  };
  const keyed = items.map((item) => ({ item, key: keyOf(item) }));
  return GROUPS.map((key) => ({
    key,
    items: keyed.filter((one) => one.key === key).map(({ item }) => item),
  })).filter((group) => group.items.length > 0);
}
