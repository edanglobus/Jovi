// The notification center (F17, B74): rows, time words, what a tap opens, the screen state.
// The API decides who gets what; this only shows it. Spec: agent-os/specs/2026-12-14-2140-notification-center
import {
  type Cents,
  DEFAULT_LOCALE,
  formatDate,
  formatMoney,
  type ListedNotification,
  type Notification,
  notificationAudience,
} from "@jovi/shared";
import { t } from "../../i18n";

export interface InboxRow {
  id: string;
  businessId: string;
  /** Category words, plus the job title when the caller may see the job (`notifications.rowTitle`);
   * a closed job's number and, for money rights, its amount (B218). */
  title: string;
  /** The business it came from (B141). */
  subtitle: string;
  time: string;
  unread: boolean;
  notification: ListedNotification;
}

// "2026-12-14" for a time, as the phone's zone sees it.
const dayOf = (at: Date, timeZone: string) =>
  new Intl.DateTimeFormat("en-CA", { timeZone }).format(at);

function dayBefore(day: string): string {
  const at = new Date(`${day}T12:00:00Z`);
  at.setUTCDate(at.getUTCDate() - 1);
  return at.toISOString().slice(0, 10);
}

/** Today: the time; yesterday: "Yesterday"; older: the date. */
function timeWords(createdAt: string, now: Date, timeZone: string): string {
  const day = dayOf(new Date(createdAt), timeZone);
  const today = dayOf(now, timeZone);
  if (day === today) {
    // Intl puts a narrow space before AM/PM; a plain one reads the same and wraps the same.
    return formatDate(createdAt, { locale: DEFAULT_LOCALE, timeZone, show: "time" }).replace(
      / /g,
      " ",
    );
  }
  if (day === dayBefore(today)) return t("notifications.yesterday");
  return formatDate(createdAt, { locale: DEFAULT_LOCALE, timeZone, show: "date" });
}

/** B218: "Job #1042 closed", plus the amount for people with money rights (the API decides). */
function closedTitle(number: number, amountCents: number | null): string {
  if (amountCents === null) return t("notifications.jobClosed", { number });
  return t("notifications.jobClosedAmount", { number, amount: formatMoney(amountCents as Cents) });
}

function rowTitle(n: ListedNotification): string {
  if (n.category === "job_closed" && n.jobNumber !== null) {
    return closedTitle(n.jobNumber, n.amountCents);
  }
  const category = t(`notifications.category.${n.category}`);
  return n.jobTitle ? t("notifications.rowTitle", { category, job: n.jobTitle }) : category;
}

/** Rows in the API's order (newest first, all businesses) and how many are unread. */
export function inboxRows(
  list: readonly ListedNotification[],
  now: Date,
  timeZone: string,
): { rows: InboxRow[]; unreadCount: number } {
  const rows = list.map((n) => ({
    id: n.id,
    businessId: n.businessId,
    title: rowTitle(n),
    subtitle: n.businessName,
    time: timeWords(n.createdAt, now, timeZone),
    unread: n.readAt === null,
    notification: n,
  }));
  return { rows, unreadCount: rows.filter((r) => r.unread).length };
}

/** The cursor of the next page, or null when there is no more. */
export const nextCursor = (page: { items: readonly unknown[]; nextCursor: string | null }) =>
  page.nextCursor;

// The Expo Router paths of the tech job screens (same shape as tech-job's routes; that door
// also carries screens, which plain .ts tests can't load).
export type TapTarget =
  | {
      pathname: "/offer/[jobId]" | "/job/[jobId]" | "/question-line/[jobId]";
      params: { jobId: string; businessId: string };
    }
  | "/today"
  | null;

const techScreens: Partial<
  Record<Notification["category"], "/offer/[jobId]" | "/question-line/[jobId]">
> = {
  job_offer: "/offer/[jobId]",
  fix_answered: "/question-line/[jobId]",
  // The job is canceled: the offer screen says the offer is no longer open (B219).
  offer_canceled: "/offer/[jobId]",
};

/**
 * A tap marks an unread row read, then opens: an offer (or a canceled one) its offer screen, an answered fix the
 * job's money line (the job is done), other tech categories the job screen, owner categories
 * the Today tab (no owner job screen yet). No job: nothing.
 */
export function tapAction(n: Notification): { markRead: boolean; open: TapTarget } {
  const markRead = n.readAt === null;
  if (n.jobId === null) return { markRead, open: null };
  if (notificationAudience[n.category] === "owner") return { markRead, open: "/today" };
  const params = { jobId: n.jobId, businessId: n.businessId };
  const pathname = techScreens[n.category] ?? "/job/[jobId]";
  return { markRead, open: { pathname, params } };
}

export type ListState = "loading" | "failed" | "offline" | "empty" | "ready";

/** Which state the inbox shows; failed and offline offer Try again. */
export function inboxState(query: {
  isPending: boolean;
  hasData: boolean;
  count: number;
  errorCode: string | null;
}): { state: ListState; tryAgain: boolean } {
  if (query.hasData) return { state: query.count === 0 ? "empty" : "ready", tryAgain: false };
  return loadState(query);
}

/** Loading, offline or failed, for a screen with no data yet. */
export function loadState(query: { isPending: boolean; errorCode: string | null }): {
  state: "loading" | "failed" | "offline";
  tryAgain: boolean;
} {
  if (query.isPending && query.errorCode === null) return { state: "loading", tryAgain: false };
  return {
    state: query.errorCode === "service_unavailable" ? "offline" : "failed",
    tryAgain: true,
  };
}
