// The web's notification center (F17, B303): row words, time words and an export row's state.
// The API decides who gets what and every export state; this only shows it.
// Spec: agent-os/specs/2026-12-21-0026-web-big-export-queue
import {
  type BusinessActions,
  type Cents,
  type ClientListedNotification,
  EXPORT_KEEP_DAYS,
  firstNameOf,
  formatMoney,
  isGoneCode,
  listedJobWords,
  namedNotice,
  type SavedExport,
  workNotice,
} from "@jovi/shared";
import { t } from "../../i18n";
import { jobHref, viewAllBusiness } from "../ui";

// One locale until the web picks one per user.
const LOCALE = "en-US";
const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

/** Every query of this feature starts with it; a new notice reads them again. */
export const NOTIFICATIONS_KEY = ["notifications"] as const;

/** "Dec 28" in the browser's zone. */
const dayText = (at: string) =>
  new Date(at).toLocaleDateString(LOCALE, { month: "short", day: "numeric" });

/** "Now", "5 min", "2 h", then the date ("Dec 12"), as design 254:12789. */
export function timeText(createdAt: string, now: Date): string {
  const ago = now.getTime() - new Date(createdAt).getTime();
  if (ago < MINUTE_MS) return t("notifications.now");
  if (ago < HOUR_MS) return t("notifications.minutes", { count: Math.floor(ago / MINUTE_MS) });
  if (ago < DAY_MS) return t("notifications.hours", { count: Math.floor(ago / HOUR_MS) });
  return dayText(createdAt);
}

/** A row's words and whether it offers Download. */
export type RowView = { title: string; line: string; download: boolean; hint?: string };

function rowTitle(item: ClientListedNotification): string {
  if (item.category === "job_added" && item.addedJob?.techName) {
    return t("notifications.addedBy", { name: firstNameOf(item.addedJob.techName) });
  }
  const named = namedNotice(item);
  if (named) return t(`notifications.named.${named.kind}`, { name: named.name });
  if (item.jobChange) return t(`notifications.change.${item.jobChange}`);
  return t(`notifications.says.${item.category}`);
}

/** What the customer paid, tax too, in the town's place; only for who may see it (the API decides). */
const closedWords = ({ jobTitle, job, amountCents, taxCents }: ClientListedNotification) => [
  jobTitle,
  // Not `centsText`: it would bring the estimates' words into the web's first load.
  amountCents === null ? job?.area : formatMoney((amountCents + (taxCents ?? 0)) as Cents),
];

/** "just now", "5 min ago", "on Dec 12". */
export function agoText(createdAt: string, now: Date): string {
  const ago = now.getTime() - new Date(createdAt).getTime();
  if (ago < MINUTE_MS) return t("notifications.ago.now");
  const time = timeText(createdAt, now);
  return ago < DAY_MS
    ? t("notifications.ago.time", { time })
    : t("notifications.ago.date", { date: time });
}

/** Log ins on other devices, as one row (B958): null with none. The newest is first. */
export function loginsRow(logins: readonly ClientListedNotification[], now: Date) {
  const [last] = logins;
  if (!last) return null;
  const line = logins.length > 1 ? "notifications.loginsLine" : "notifications.loginLine";
  return {
    title: t("notifications.logins", { count: logins.length }),
    line: t(line, { ago: agoText(last.createdAt, now) }),
    time: timeText(last.createdAt, now),
    isNew: logins.some(({ readAt }) => readAt === null),
  };
}

const workWords = () => ({
  today: t("notifications.today"),
  tomorrow: t("notifications.tomorrow"),
  asSoon: t("notifications.asSoon"),
});

/** A row with no button: what happened, then the job (its time by the business's clock), and the business for a person in several. */
export function plainRow(
  item: ClientListedNotification,
  isInSeveral = false,
  timeZone: string | null = null,
  isNewLook = false,
  now = new Date(),
): RowView {
  const look = {
    locale: LOCALE,
    timeZone,
    urgentWord: t("notifications.urgent"),
  };
  const work = isNewLook ? workNotice(item, { ...look, now, words: workWords() }) : null;
  const added = item.category === "job_added" ? item.addedJob : null;
  return {
    title: work ? t(`notifications.work.${work.kind}`, { work: work.work }) : rowTitle(item),
    line: [
      ...(work
        ? [work.when, item.job?.urgent ? look.urgentWord : null]
        : isNewLook && item.category === "job_closed"
          ? closedWords(item)
          : listedJobWords(item, look)),
      isInSeveral ? item.businessName : null,
    ]
      .filter((words) => words)
      .join(isNewLook ? ", " : ", "),
    download: false,
    ...(added?.customerHasOpenJob && { hint: t("notifications.hasOpenJob") }),
  };
}

/**
 * Where a press on the row goes: its job, when the person sees every job there; else null (B438, B694).
 * The link names the business when Jobs shows another one (B708).
 * The API sends `jobTitle` only for a job the person may see now. No list of kinds: a new one links too.
 */
export const rowHref = (
  { category, addedJob, jobId, jobTitle, businessId }: ClientListedNotification,
  businesses: BusinessActions,
): string | null =>
  jobId &&
  jobTitle &&
  businesses[businessId]?.includes("job.view_all") &&
  (category !== "job_added" || addedJob)
    ? jobHref(jobId, businessId === viewAllBusiness(businesses) ? undefined : businessId)
    : null;

/** The export a row is about, when it is an `export_ready` row with one. */
export const exportOf = (item: ClientListedNotification) =>
  item.category === "export_ready" ? item.exportId : null;

/**
 * An export row from its export's read: ready with Download, expired, gone, or still asking.
 * `noFile`: Download's read came back with no link, so a `ready` export is gone after all.
 */
export function exportRow(read: {
  saved: SavedExport | undefined;
  errorCode: string | null;
  noFile?: boolean;
}) {
  // Not yours, not in this business, or gone: the API answers the same for each (B173).
  if (isGoneCode(read.errorCode)) {
    return { title: t("notifications.exportGone"), line: "", download: false };
  }
  if (read.errorCode !== null) {
    return {
      title: t("notifications.exportReady"),
      line: t("notifications.fileFailed"),
      download: true,
    };
  }
  if (!read.saved) {
    return {
      title: t("notifications.exportReady"),
      line: t("notifications.checking"),
      download: false,
    };
  }
  const { state, jobs, expiresAt } = read.saved;
  if (state === "expired") {
    return {
      title: t("notifications.exportExpired"),
      line: t("notifications.exportExpiredLine", { days: EXPORT_KEEP_DAYS }),
      download: false,
    };
  }
  if (state !== "ready" || expiresAt === null || read.noFile) {
    return { title: t("notifications.exportGone"), line: "", download: false };
  }
  return {
    title: t("notifications.exportReady"),
    line: t("notifications.exportReadyLine", {
      count: jobs,
      jobs: jobs.toLocaleString(LOCALE),
      date: dayText(expiresAt),
    }),
    download: true,
  };
}

export type PanelState = "loading" | "error" | "empty" | "ready";

/** Which state the panel shows. */
export function panelState(query: {
  isPending: boolean;
  isError: boolean;
  count: number;
}): PanelState {
  if (query.isError) return "error";
  if (query.isPending) return "loading";
  return query.count === 0 ? "empty" : "ready";
}
