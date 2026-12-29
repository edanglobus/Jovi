// Excel export of the filtered job list (F12, B27; Per tech sheet B193). The jobs module decides
// the rows, order and what the caller may see; this only pages through it and lays it out.
// Spec: agent-os/specs/2026-12-15-0200-history-export,
// agent-os/specs/2026-12-15-1130-export-tech-summary
import {
  EXPORT_INSTANT_MAX_JOBS,
  EXPORT_MAX_JOBS,
  err,
  type JobFilters,
  type JobSearchPage,
  type JobsExport,
  ok,
  paymentMethodWords,
  type Result,
  statusTexts,
  statusWord,
  XLSX_MIME_TYPE,
} from "@jovi/shared";
import { AppError } from "../../../platform/errors";
import type {
  BusinessNamesPort,
  ExportAuditRepo,
  ExportedJob,
  JobListPort,
  SheetCell,
  SheetPort,
  TimeZoneRepo,
} from "./ports";
import {
  dollars,
  hasTax,
  localTime,
  MONEY_FORMAT,
  REMOVED_PERSON,
  taxColumns,
} from "./sheet-cells";
import { techSheet } from "./tech-summary";

/** Rows per read of the list. */
export const EXPORT_PAGE_SIZE = 1000;

const NOT_PAID = "Not paid";

/** How it was paid. A job closed as not paid is in the list, with no money in it yet (B933). */
const paymentCell = ({ paymentMethod, notPaid }: ExportedJob) => {
  if (paymentMethod !== null) return paymentMethodWords[paymentMethod];
  return notPaid ? NOT_PAID : null;
};

/** An imported job has only its day: its file has no time (B855). */
const startCell = (job: ExportedJob, zone: string) =>
  localTime(job.start, zone).slice(0, job.imported ? "yyyy-mm-dd".length : undefined);

/** `withTax`: show the Tax and Total columns; a compare decides once for its two months (B721). */
export function jobsSheet(
  items: ExportedJob[],
  zones: Map<string, string>,
  /** Names by business id, when the list spans more than one; else null. */
  names: ReadonlyMap<string, string> | null,
  withTax = hasTax(items),
) {
  const tax = taxColumns(withTax);
  const columns = [
    "Date",
    "Job type",
    "Customer",
    "Address",
    "Technician",
    "Status",
    "Payment",
    "Amount",
    ...tax.columns,
    ...(names ? ["Business"] : []),
  ];
  const rows = items.map((job): SheetCell[] => [
    startCell(job, zones.get(job.businessId) ?? "UTC"),
    job.jobType.name,
    job.isCopy ? null : job.customerName,
    job.isCopy ? null : job.address,
    job.techId === null ? job.techName : (job.techName ?? REMOVED_PERSON),
    statusTexts[`status.${statusWord(job.status)}`],
    paymentCell(job),
    job.amountCents === null ? null : dollars(job.amountCents),
    ...tax.cells(job),
    ...(names ? [names.get(job.businessId) ?? job.businessId] : []),
  ]);
  return { name: "Jobs", columns, rows, formats: { Amount: MONEY_FORMAT, ...tax.formats } };
}

/** One line per business: all listed jobs and the done amount (the list's totals). */
function summarySheet(
  totals: JobSearchPage["totals"],
  names: ReadonlyMap<string, string>,
  withTax: boolean,
) {
  const tax = taxColumns(withTax);
  return {
    name: "Summary",
    columns: ["Business", "Jobs", "Amount", ...tax.columns],
    rows: totals.map((t): SheetCell[] => [
      names.get(t.businessId) ?? t.businessId,
      t.jobs,
      dollars(t.amountCents),
      ...tax.cells(t),
    ]),
    formats: { Amount: MONEY_FORMAT, ...tax.formats },
  };
}

export interface ExportJobsDeps {
  searchJobs: JobListPort;
  timeZones: TimeZoneRepo;
  businessNames: BusinessNamesPort;
  sheets: SheetPort;
  exportAudit: ExportAuditRepo;
}

/** Every page of the list for these filters; null when it holds more than `max` jobs. */
export async function readList(
  searchJobs: JobListPort,
  userId: string,
  filters: JobFilters,
  max = EXPORT_MAX_JOBS,
) {
  const items: ExportedJob[] = [];
  let totals: JobSearchPage["totals"] = [];
  let cursor: string | undefined;
  do {
    const read = await searchJobs(userId, {
      ...filters,
      limit: EXPORT_PAGE_SIZE,
      ...(cursor === undefined ? {} : { cursor }),
    });
    // Only cursors the list itself made are sent back.
    if (!read.ok) {
      throw new AppError({
        kind: "internal",
        code: "export_cursor_refused",
        message: "The job list refused its own cursor",
      });
    }
    if (cursor === undefined) {
      totals = read.value.totals;
      if (countOf(totals) > max) return null;
    }
    items.push(...read.value.items);
    cursor = read.value.nextCursor ?? undefined;
  } while (cursor !== undefined);
  return { items, totals };
}

export const countOf = (totals: JobSearchPage["totals"]) =>
  totals.reduce((sum, t) => sum + t.jobs, 0);

/** Keeps the export's audit row; throws (42501) when the right is gone, so no file is made. */
export type RecordExport = (totals: JobSearchPage["totals"]) => Promise<void>;

/**
 * The job-list workbook for these filters, read as `userId`: the same sheets for the instant
 * export and the queued one (B173), each with its own job limit `max` (B304). Records the audit
 * row before the file is built; the queued export passes its own `record`, keyed on its export id.
 */
export async function jobsExportFile(
  deps: ExportJobsDeps,
  userId: string,
  filters: JobFilters,
  max: number,
  record: RecordExport = (totals) =>
    deps.exportAudit.recordJobsExport(
      userId,
      totals.map((t) => ({ businessId: t.businessId, jobs: t.jobs })),
    ),
): Promise<
  Result<{ file: Uint8Array; totals: JobSearchPage["totals"] }, "export_too_large" | "not_found">
> {
  const list = await readList(deps.searchJobs, userId, filters, max);
  if (list === null) return err("export_too_large");
  const { items, totals } = list;

  const zones = new Map<string, string>();
  for (const { businessId } of totals) {
    const zone = await deps.timeZones.read(userId, businessId);
    if (zone === null) return err("not_found");
    zones.set(businessId, zone);
  }

  // Before the file: the database checks the right live (42501: 403, no file) and keeps one
  // row per business, only the count (ADR 0011).
  await record(totals);

  const names = new Map(
    (await deps.businessNames(userId)).map(({ id, name }) => [id, name] as const),
  );
  const nameColumn = totals.length > 1 ? names : null;
  const file = await deps.sheets.write({
    sheets: [
      jobsSheet(items, zones, nameColumn),
      summarySheet(totals, names, hasTax(items)),
      techSheet(items, totals, nameColumn),
    ],
  });
  return ok({ file, totals });
}

export const exportJobs =
  (deps: ExportJobsDeps) =>
  async (
    userId: string,
    filters: JobFilters,
  ): Promise<Result<JobsExport, "export_too_large" | "not_found">> => {
    // Bigger lists go to the queue (queueJobsExport), not one request (B304).
    const built = await jobsExportFile(deps, userId, filters, EXPORT_INSTANT_MAX_JOBS);
    if (!built.ok) return built;
    const { file, totals } = built.value;
    return ok({
      fileBase64: Buffer.from(file).toString("base64"),
      mimeType: XLSX_MIME_TYPE,
      jobs: countOf(totals),
      totals,
    });
  };
