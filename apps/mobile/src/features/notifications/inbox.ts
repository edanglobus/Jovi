// The notification center (F17, B74): rows, time words, what a tap opens, the screen state.
// The API decides who gets what; this only shows it. Spec: agent-os/specs/2026-12-14-2140-notification-center
import {
  ApiFailure,
  type BusinessActions,
  businessClock,
  type Cents,
  type ClientListedNotification,
  type ClientNotification,
  DEFAULT_LOCALE,
  EXPORT_KEEP_DAYS,
  type ExportWithLink,
  firstNameOf,
  formatDate,
  formatMoney,
  listedJobWords,
  namedNotice,
  notificationAudience,
  type PermissionKey,
  type SavedExport,
  workNotice,
  XLSX_MIME_TYPE,
} from "@jovi/shared";
import { t } from "../../i18n";
import { ownerJobRoute } from "../owner-job";
import { pastJobRoute } from "../past-job";
import type { ShareDevice } from "../shell";

export interface InboxRow {
  id: string;
  businessId: string;
  /** What happened (`notifications.says.*`); a closed job's number and, for money rights, its amount (B218). */
  title: string;
  /** The job when the person may see it, and the business when they are in several (B141). */
  subtitle: string;
  time: string;
  /** The customer already had an open job when a tech added this one (B707). */
  hint?: string;
  unread: boolean;
  /** One row for log ins on other devices: the new ones it stands for. */
  logins?: readonly string[];
  notification: ClientListedNotification;
}

// "2026-12-14" for a time, as the phone's zone sees it.
const dayOf = (at: Date, timeZone: string) => businessClock(at, timeZone).day;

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

/** What the customer paid, tax too (B721), for people with money rights (the API decides). */
const paidText = ({ amountCents, taxCents }: ClientListedNotification): string | null =>
  amountCents === null ? null : formatMoney((amountCents + (taxCents ?? 0)) as Cents);

/** B218: "Job #1042 closed", plus what the customer paid. */
function closedTitle(number: number, n: ClientListedNotification): string {
  const amount = paidText(n);
  if (amount === null) return t("notifications.jobClosed", { number });
  return t("notifications.jobClosedAmount", { number, amount });
}

function rowTitle(n: ClientListedNotification): string {
  const named = namedNotice(n);
  if (named) return t(`notifications.named.${named.kind}`, { name: named.name });
  if (n.category === "job_closed" && n.jobNumber !== null) {
    return closedTitle(n.jobNumber, n);
  }
  if (n.addedJob?.techName) {
    return t("notifications.addedBy", { name: firstNameOf(n.addedJob.techName) });
  }
  if (n.jobChange) return t(`notifications.change.${n.jobChange}`);
  return t(`notifications.says.${n.category}`);
}

function rowLine(
  n: ClientListedNotification,
  isInSeveral: boolean,
  timeZone: string | null,
): string {
  const look = { locale: DEFAULT_LOCALE, timeZone, urgentWord: t("notifications.urgent") };
  // Its title has the amount when it names nobody.
  const paid = n.category === "job_closed" && namedNotice(n) ? paidText(n) : null;
  return [...listedJobWords(n, look), paid, isInSeveral ? n.businessName : null]
    .filter((words) => words)
    .join(", ");
}

// Saved exports in the inbox (B302). Spec: agent-os/specs/2026-12-21-0104-phone-big-export-queue

/** What getExport answered for a row: the export, or gone (404 or 403). */
export type ExportRead = { kind: "found"; export: SavedExport } | { kind: "gone" };

/** Export reads by export id; a row with no read yet shows the plain words. */
export type ExportReads = ReadonlyMap<string, ExportRead>;

/** An export_ready row that names its export; only these read or open a file. */
export type ExportRow = ClientListedNotification & { category: "export_ready"; exportId: string };

const isExportRow = (n: ClientListedNotification): n is ExportRow =>
  n.category === "export_ready" && n.exportId !== null;

export const exportRowOf = (n: ClientListedNotification): ExportRow | null =>
  isExportRow(n) ? n : null;

/** getExport's ask for an export_ready row: always the row's own business. Others: null. */
export function exportReadRequest(n: ClientListedNotification) {
  const row = exportRowOf(n);
  if (!row) return null;
  return { params: { exportId: row.exportId }, query: { businessId: row.businessId } };
}

/** A failed read: 404 or 403 mean the file is gone; anything else is unknown (null). */
export function exportReadOf(error: unknown): ExportRead | null {
  const code = error instanceof ApiFailure ? error.code : null;
  return code === "not_found" || code === "permission_denied" ? { kind: "gone" } : null;
}

type ExportLook = "ready" | "expired" | "gone";

function exportLook(read: ExportRead | undefined): ExportLook | null {
  if (read === undefined) return null;
  if (read.kind === "gone") return "gone";
  if (read.export.state === "ready") return "ready";
  return read.export.state === "expired" ? "expired" : "gone";
}

const jobsWords = (jobs: number) =>
  t("notifications.exportJobs", { count: jobs, jobs: jobs.toLocaleString(DEFAULT_LOCALE) });

function exportWords(
  n: ClientListedNotification,
  read: ExportRead | undefined,
  isInSeveral: boolean,
) {
  const business = isInSeveral ? n.businessName : "";
  const look = exportLook(read);
  if (look === "ready" && read?.kind === "found") {
    return { title: t("notifications.exportReady"), subtitle: jobsWords(read.export.jobs) };
  }
  if (look === "expired") {
    return {
      title: t("notifications.exportExpired"),
      subtitle: t("notifications.exportKept", { count: EXPORT_KEEP_DAYS }),
    };
  }
  if (look === "gone") return { title: t("notifications.exportGone"), subtitle: business };
  return { title: t("notifications.exportReady"), subtitle: business };
}

/**
 * A tap on an export_ready row marks it read, then opens the file unless it is known gone. A row
 * with no export id opens nothing.
 */
export function exportTapAction(
  n: ClientListedNotification,
  read: ExportRead | undefined,
): { markRead: boolean; openExport: ExportRow | null } {
  const look = exportLook(read);
  const row = look === null || look === "ready" ? exportRowOf(n) : null;
  return { markRead: n.readAt === null, openExport: row };
}

export type ExportOpen = "opened" | "expired" | "gone" | "failed";

/** Words after a tap; null when the share sheet opened. */
export function exportOpenWords(result: ExportOpen): string | null {
  if (result === "expired") return t("notifications.exportExpired");
  if (result === "gone") return t("notifications.exportGone");
  return result === "failed" ? t("notifications.exportFailed") : null;
}

/** "Servlex · Dec 21, 2026 · 2,480 jobs.xlsx": the saved export keeps no period, so its day. */
export function savedExportFileName(saved: SavedExport, timeZone: string): string {
  const day = formatDate(saved.createdAt, { locale: DEFAULT_LOCALE, timeZone, show: "date" });
  return t("notifications.exportFileName", {
    day,
    count: saved.jobs,
    jobs: saved.jobs.toLocaleString(DEFAULT_LOCALE),
  });
}

/**
 * A tap on a ready row: ask getExport again for a fresh link, download it to the cache and open
 * the share sheet. What the read learned goes to `remember`, so the row's words follow it. The
 * link is never logged or kept; a failed download logs the export id only.
 */
export async function openExportFile(open: {
  exportId: string;
  read: () => Promise<ExportWithLink>;
  remember: (read: ExportRead) => void;
  device: Pick<ShareDevice, "downloadFile" | "share">;
  timeZone: string;
  log: (message: string, data: { exportId: string; error: string }) => void;
}): Promise<ExportOpen> {
  let answer: ExportWithLink;
  try {
    answer = await open.read();
  } catch (error) {
    const gone = exportReadOf(error);
    if (!gone) return "failed";
    open.remember(gone);
    return "gone";
  }
  open.remember({ kind: "found", export: answer.export });
  if (answer.link === null) return answer.export.state === "expired" ? "expired" : "gone";
  try {
    const uri = await open.device.downloadFile(
      answer.link.url,
      savedExportFileName(answer.export, open.timeZone),
    );
    await open.device.share(uri, XLSX_MIME_TYPE);
    return "opened";
  } catch (error) {
    open.log("export download failed", {
      exportId: open.exportId,
      error: error instanceof Error ? error.name : "unknown",
    });
    return "failed";
  }
}

/** "New job: rekey" over "Tomorrow, 8:00 AM" (B1016); null: any other notice. */
function workWords(
  n: ClientListedNotification,
  now: Date,
  isInSeveral: boolean,
  timeZone: string | null,
) {
  const words = {
    today: t("notifications.today"),
    tomorrow: t("notifications.tomorrow"),
    asSoon: t("notifications.asSoon"),
  };
  const notice = workNotice(n, { now, locale: DEFAULT_LOCALE, timeZone, words });
  if (!notice) return null;
  const urgent = n.job?.urgent ? t("notifications.urgent") : null;
  const line = [notice.when, urgent, isInSeveral ? n.businessName : null];
  return {
    title: t(`notifications.work.${notice.kind}`, { work: notice.work }),
    subtitle: line.filter(Boolean).join(", "),
  };
}

/** Rows in the API's order (newest first, all businesses) and how many are unread. */
export function inboxRows(
  list: readonly ClientListedNotification[],
  now: Date,
  timeZone: string,
  exportReads: ExportReads = new Map(),
  /** The person is in more than one business. */
  isInSeveral = false,
  /** A job's time is told by its business's clock, as on the push. */
  businessZones: Readonly<Record<string, string | undefined>> = {},
  isNewLook = false,
): { rows: InboxRow[]; unreadCount: number } {
  const rows = list.map((n) => ({
    id: n.id,
    businessId: n.businessId,
    ...(n.category === "export_ready"
      ? exportWords(n, n.exportId === null ? undefined : exportReads.get(n.exportId), isInSeveral)
      : {
          title: rowTitle(n),
          subtitle: rowLine(n, isInSeveral, businessZones[n.businessId] ?? null),
          ...(isNewLook && workWords(n, now, isInSeveral, businessZones[n.businessId] ?? null)),
        }),
    time: timeWords(n.createdAt, now, timeZone),
    ...(n.addedJob?.customerHasOpenJob && { hint: t("notifications.hasOpenJob") }),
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
  | ReturnType<typeof ownerJobRoute>
  | ReturnType<typeof pastJobRoute>
  | "/today"
  | null;

const techScreens: Partial<
  Record<ClientNotification["category"], "/offer/[jobId]" | "/question-line/[jobId]">
> = {
  job_offer: "/offer/[jobId]",
  fix_answered: "/question-line/[jobId]",
  // The job is canceled: the offer screen says the offer is no longer open (B219).
  offer_canceled: "/offer/[jobId]",
};

type OpenedNotice = Pick<ClientNotification, "category" | "jobId" | "businessId">;
/** What the person may do in the notice's own business. */
type Can = (action: PermissionKey) => boolean;

const isFailedEmail = ({ category }: OpenedNotice) =>
  category === "invoice_email_failed" || category === "estimate_email_failed";

const isEstimateAnswer = ({ category }: OpenedNotice) =>
  category === "estimate_approved" || category === "estimate_declined";

/**
 * What an owner's notice about a job opens (B584): Past job for one that is closed, else Owner job. Each asks the
 * rights its screen reads with; without them, and for a kind about the whole day, the Today tab.
 */
function ownerTarget({ category }: OpenedNotice, jobId: string, businessId: string, can: Can) {
  if (category === "evening_summary" || !can("job.view_all")) return "/today";
  if (category === "job_closed" || category === "fix_requested") {
    return pastJobRoute(jobId, businessId);
  }
  return can("team.manage") ? ownerJobRoute(jobId, businessId) : "/today";
}

/**
 * What a notice opens, from its row or its push (B389): an offer (or a canceled one) its offer screen, an answered fix the
 * job's money line (the job is done), other tech categories the job screen, a failed invoice or
 * estimate email the owner's job screen (B451, B532), an answered estimate that one for who sees every job there (B333),
 * other owner categories as `ownerTarget` says, unknown kinds the Today tab. No job: null.
 */
export function openTarget(n: OpenedNotice, actions: BusinessActions): TapTarget {
  if (n.jobId === null) return null;
  const can: Can = (action) => actions[n.businessId]?.includes(action) ?? false;
  if (isFailedEmail(n) || (isEstimateAnswer(n) && can("job.view_all"))) {
    return ownerJobRoute(n.jobId, n.businessId);
  }
  // An unknown kind may be a tech's or an owner's; Today works for both (B511).
  if (n.category === "unknown") return "/today";
  if (notificationAudience[n.category] === "owner") {
    return ownerTarget(n, n.jobId, n.businessId, can);
  }
  const params = { jobId: n.jobId, businessId: n.businessId };
  const pathname = techScreens[n.category] ?? "/job/[jobId]";
  return { pathname, params };
}

/** A tap on a row marks it read when it is unread, then opens its target. */
export function tapAction(
  n: ClientNotification,
  actions: BusinessActions = {},
): { markRead: boolean; open: TapTarget } {
  return { markRead: n.readAt === null, open: openTarget(n, actions) };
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
