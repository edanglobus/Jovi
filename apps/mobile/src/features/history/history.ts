// One month's job list and its Excel export (F12, B27). The API decides the list, the totals and
// the file; this builds the asks, the words and the states.
// Spec: agent-os/specs/2026-12-15-0200-history-export
import type {
  BusinessActions,
  JobFilters,
  JobListItem,
  JobSearchPage,
  JobStatus,
  JobsExport,
  MonthInsights,
  PaymentMethod,
  QueueJobsExportBody,
  Refused,
  SavedExport,
} from "@jovi/shared";
import {
  ApiFailure,
  DEFAULT_LOCALE,
  dateTimeFormat,
  EXPORT_INSTANT_MAX_JOBS,
  EXPORT_MAX_BUILDING,
  isGoneCode,
  isRefused,
  monthBounds,
  paidCents,
} from "@jovi/shared";
import { personName, t } from "../../i18n";
import { jobsBusiness } from "../job-routes";
import { originalText } from "../job-words";
import { owedAmount } from "../not-paid";
import { pastJobRoute } from "../past-job";
import type { ShareDevice } from "../shell";

export interface HistoryFilters {
  /** The Closed chip: done and canceled jobs only. Off: every status. */
  closed: boolean;
  /** Picked in the filter sheet; wins over the Closed chip when not empty. */
  statuses: JobStatus[];
  methods: PaymentMethod[];
}

export interface HistoryContext {
  businessId: string;
  /** yyyy-mm. */
  month: string;
  /** IANA zone of the business; month bounds follow it. */
  timeZone: string;
}

export const CLOSED_STATUSES: JobStatus[] = ["done", "canceled"];
/** Open in the filter sheet: every status before a close (as B24). */
export const OPEN_STATUSES: JobStatus[] = ["new", "offered", "accepted", "on_the_way", "arrived"];

export const defaultHistoryFilters = (): HistoryFilters => ({
  closed: true,
  statuses: [],
  methods: [],
});

/** Something is picked in the filter sheet. */
export const isFiltered = ({ statuses, methods }: HistoryFilters): boolean =>
  statuses.length + methods.length > 0;

/** Reset in the filter sheet goes back to the screen's defaults. */
export const resetHistoryFilters = (_picked: HistoryFilters): HistoryFilters =>
  defaultHistoryFilters();

/** The filters both the list and the export send. */
function filtersOf(ctx: HistoryContext, filters: HistoryFilters): JobFilters {
  const statuses =
    filters.statuses.length > 0 ? filters.statuses : filters.closed ? CLOSED_STATUSES : undefined;
  return {
    businessId: ctx.businessId,
    ...monthBounds(ctx.month, ctx.timeZone),
    ...(statuses ? { statuses: [...statuses] } : {}),
    ...(filters.methods.length > 0 ? { paymentMethods: [...filters.methods] } : {}),
  };
}

/** searchJobs body for one page of the month list. */
export const historyQuery = (ctx: HistoryContext, filters: HistoryFilters, cursor?: string) => ({
  ...filtersOf(ctx, filters),
  ...(cursor === undefined ? {} : { cursor }),
});

/** "Show N jobs" asks the count only: one row, the totals carry the number. */
export const filterCountQuery = (ctx: HistoryContext, filters: HistoryFilters) => ({
  ...filtersOf(ctx, filters),
  limit: 1,
});

/** exportJobs body: exactly the screen's filters. */
export const exportRequest = (ctx: HistoryContext, filters: HistoryFilters): JobFilters =>
  filtersOf(ctx, filters);

export const nextHistoryCursor = (page: JobSearchPage | Refused): string | undefined =>
  isRefused(page) ? undefined : (page.nextCursor ?? undefined);

/** Jobs counted by searchJobs, across the businesses of the answer. */
export const totalJobs = (totals: JobSearchPage["totals"]): number =>
  totals.reduce((sum, line) => sum + line.jobs, 0);

export const historyHeader = (totals: JobSearchPage["totals"]): string =>
  t("history.listHeader", { count: totalJobs(totals) });

export const filterCountLabel = (count: number): string => t("history.showJobs", { count });

const money = new Intl.NumberFormat(DEFAULT_LOCALE, {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});
export const wholeDollars = (cents: number) => money.format(cents / 100);

export interface HistoryRow {
  id: string;
  title: string;
  subtitle: string;
  amount: string;
}

const holderOf = ({ techId, techName }: JobListItem, me: string | null) => {
  if (techId === null) return techName;
  return techId === me ? t("day.ownedByYou") : personName(techName);
};

/** "Car lockout" / "Maria Lopez · Mike · Nov 14" / "$180". Hidden names are left out. */
export function historyRow(
  item: JobListItem,
  timeZone: string,
  me: string | null = null,
): HistoryRow {
  const day = dateTimeFormat(DEFAULT_LOCALE, {
    month: "short",
    day: "numeric",
    timeZone,
  }).format(new Date(item.start));
  const paid = paidCents(item);
  return {
    id: item.id,
    title: t("history.rowTitle", { type: item.jobType.name, number: item.number }),
    subtitle: [
      item.customerName,
      holderOf(item, me),
      day,
      originalText(item, timeZone),
      item.status === "canceled" ? t("status.canceled") : null,
    ]
      .filter((part) => part !== null)
      .join(", "),
    amount: owedAmount(item) ?? (paid === null ? "" : wholeDollars(paid)),
  };
}

export type HistoryState = "loading" | "offline" | "failed" | "gone" | "empty" | "ready";

/** Which state Month detail shows. A failed reload keeps the list, unless access is gone. */
export function historyState(query: {
  isPending: boolean;
  data: JobSearchPage | undefined;
  errorCode: string | null;
  offline: boolean;
}): HistoryState {
  if (isGoneCode(query.errorCode)) return "gone";
  if (query.data) return query.data.items.length === 0 ? "empty" : "ready";
  if (query.isPending) return "loading";
  return query.offline ? "offline" : "failed";
}

/** Nothing listed, nothing to export. */
export const exportButtonOn = (page: JobSearchPage | undefined): boolean =>
  page !== undefined && page.items.length > 0;

export type ExportState = "idle" | "exporting" | "building" | "offline" | "failed";

export function exportState(run: {
  isPending: boolean;
  errorCode: string | null;
  offline: boolean;
  /** A big export was queued and its sheet is open (B302). */
  building?: boolean;
}): ExportState {
  if (run.isPending) return "exporting";
  if (run.building) return "building";
  if (run.offline) return "offline";
  return run.errorCode === null ? "idle" : "failed";
}

/** "Servlex · Nov 2026 · 142 jobs.xlsx"; months are labels, so no time zone shift. */
export function exportFileName(month: string, jobs: number): string {
  const label = dateTimeFormat(DEFAULT_LOCALE, {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${month}-01T00:00:00Z`));
  return t("history.fileName", {
    month: label,
    count: jobs,
    jobs: jobs.toLocaleString(DEFAULT_LOCALE),
  });
}

export type { ShareDevice };

type FileDevice = Pick<ShareDevice, "writeFile" | "share">;

export async function shareExport(answer: JobsExport, month: string, device: FileDevice) {
  const uri = await device.writeFile(exportFileName(month, answer.jobs), answer.fileBase64);
  await device.share(uri, answer.mimeType);
}

/**
 * The Export button's work: ask the API, then share. A failed or offline ask throws before any
 * file is written, so no share sheet opens and the screen shows the error state.
 */
export async function runExport(
  fetchExport: () => Promise<JobsExport>,
  month: string,
  device: FileDevice,
) {
  const answer = await fetchExport();
  await shareExport(answer, month, device);
}

// Big exports (B302). Spec: agent-os/specs/2026-12-21-0104-phone-big-export-queue

/**
 * The queue id: Try again after a failed queue keeps the id (the API answers the same, nothing
 * is queued twice); a new press makes a new one.
 */
export function queueExportId(
  press: "new" | "tryAgain",
  kept: string | null,
  makeId: () => string,
): string {
  return press === "tryAgain" && kept !== null ? kept : makeId();
}

/**
 * The Export button's work: up to EXPORT_INSTANT_MAX_JOBS listed jobs export now and share, more
 * are queued and the building sheet shows. A 403 from the queue falls back to the instant export
 * (the API decides who may queue). Other failures throw for the screen's error states.
 */
export async function runExportPress(press: {
  totals: JobSearchPage["totals"];
  id: string;
  ctx: HistoryContext;
  filters: HistoryFilters;
  exportJobs: (body: JobFilters) => Promise<JobsExport>;
  queueExport: (body: QueueJobsExportBody) => Promise<SavedExport>;
  device: FileDevice;
}): Promise<"shared" | "building"> {
  const body = exportRequest(press.ctx, press.filters);
  const instant = async () => {
    await runExport(() => press.exportJobs(body), press.ctx.month, press.device);
    return "shared" as const;
  };
  if (totalJobs(press.totals) <= EXPORT_INSTANT_MAX_JOBS) return instant();
  try {
    await press.queueExport({ id: press.id, ...body, businessId: press.ctx.businessId });
    return "building";
  } catch (error) {
    if (error instanceof ApiFailure && error.code === "permission_denied") return instant();
    throw error;
  }
}

/** The building sheet's words (design 251:9023). */
export const buildingSheet = (month: string, jobs: number) => ({
  tile: t("history.xlsxTile"),
  fileName: exportFileName(month, jobs),
  title: t("history.building"),
  body: t("history.buildingBody"),
  button: t("history.buildingOk"),
});

/** The export failed state's words; too many exports building has its own body. */
export function exportFailedWords(code: string | null): { title: string; body: string } {
  return {
    title: t("history.exportFailed"),
    body:
      code === "too_many_exports"
        ? t("history.tooManyExports", { count: EXPORT_MAX_BUILDING })
        : t("history.exportFailedBody"),
  };
}

export interface HistoryTile {
  key: string;
  label: string;
  value: string;
}

/** Revenue, then Profit (all techs) or My earnings (a tech's own jobs), as B26. */
export function historyTiles(month: MonthInsights): HistoryTile[] {
  const own = month.scope === "own";
  const second = own ? month.current.earningsCents : month.current.businessProfitCents;
  return [
    {
      key: "revenue",
      label: t("history.revenue"),
      value: wholeDollars(month.current.revenueCents),
    },
    {
      key: own ? "earnings" : "profit",
      label: t(own ? "history.myEarnings" : "history.profit"),
      // Null in an owner's month: imported jobs whose file doesn't say it (B856).
      value:
        second === null ? t(own ? "history.noValue" : "insights.notKnown") : wholeDollars(second),
    },
  ];
}

/** The same business as the Jobs tab. */
export const historyBusiness = jobsBusiness;

/** The route param: a yyyy-mm month, or null for the business's current month. */
export const monthParam = (value: string | string[] | undefined): string | null =>
  typeof value === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(value) ? value : null;

/**
 * B314: a done row opens Past job when the person has `job.view_all` in the job's business
 * (display only; the API checks), a canceled one too: who canceled it, when and why. Techs open nothing.
 */
export const historyRowRoute = (item: JobListItem, businesses: BusinessActions) =>
  (item.status === "done" || item.status === "canceled") &&
  businesses[item.businessId]?.includes("job.view_all")
    ? pastJobRoute(item.id, item.businessId)
    : null;
