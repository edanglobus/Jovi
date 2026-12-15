// Excel export of the filtered job list (F12, B27). The jobs module decides the rows, order and
// what the caller may see; this only pages through it and lays it out.
// Spec: agent-os/specs/2026-12-15-0200-history-export
import { randomUUID } from "node:crypto";
import {
  EXPORT_MAX_JOBS,
  err,
  type JobFilters,
  type JobListItem,
  type JobSearchPage,
  type JobStatus,
  type JobsExport,
  ok,
  type PaymentMethod,
  type Result,
  XLSX_MIME_TYPE,
} from "@jovi/shared";
import type { AuditLog } from "../../../platform/audit";
import { AppError } from "../../../platform/errors";
import type { JobListPort, SheetCell, SheetPort, TimeZoneRepo } from "./ports";

/** Rows per read of the list. */
export const EXPORT_PAGE_SIZE = 1000;

const statusWords: Record<JobStatus, string> = {
  new: "New",
  offered: "Offered",
  accepted: "Accepted",
  on_the_way: "On the way",
  arrived: "Arrived",
  done: "Done",
  canceled: "Canceled",
};

const methodWords: Record<PaymentMethod, string> = {
  cash: "Cash",
  card: "Card",
  check: "Check",
  zelle: "Zelle",
  venmo: "Venmo",
};

export const MONEY_FORMAT = "#,##0.00";
export const dollars = (cents: number) => cents / 100;

/** "yyyy-mm-dd HH:mm" in the business time zone. */
export function localTime(utc: string, timeZone: string): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(new Date(utc))
      .map((p) => [p.type, p.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}`;
}

function jobsSheet(items: JobListItem[], zones: Map<string, string>, manyBusinesses: boolean) {
  const columns = [
    "Date",
    "Job type",
    "Customer",
    "Address",
    "Technician",
    "Status",
    "Payment",
    "Amount",
    ...(manyBusinesses ? ["Business"] : []),
  ];
  const rows = items.map((job): SheetCell[] => [
    localTime(job.start, zones.get(job.businessId) ?? "UTC"),
    job.jobType.name,
    job.customerName,
    job.address,
    job.techName,
    statusWords[job.status],
    job.paymentMethod === null ? null : methodWords[job.paymentMethod],
    job.amountCents === null ? null : dollars(job.amountCents),
    ...(manyBusinesses ? [job.businessId] : []),
  ]);
  return { name: "Jobs", columns, rows, formats: { Amount: MONEY_FORMAT } };
}

/** Per business its total line, then one line per tech (done jobs, done amount). Never across businesses. */
function summarySheet(items: JobListItem[], totals: JobSearchPage["totals"]) {
  const rows: SheetCell[][] = [];
  for (const total of totals) {
    rows.push([total.businessId, null, total.jobs, dollars(total.amountCents)]);
    // By tech id: two techs may share a name.
    const techs = new Map<string, { name: string; jobs: number; cents: number }>();
    for (const job of items) {
      if (job.businessId !== total.businessId || job.status !== "done" || job.techId === null) {
        continue;
      }
      const line = techs.get(job.techId) ?? { name: job.techName ?? "", jobs: 0, cents: 0 };
      line.jobs += 1;
      line.cents += job.amountCents ?? 0;
      techs.set(job.techId, line);
    }
    const byName = [...techs.values()].sort((a, b) => a.name.localeCompare(b.name));
    for (const line of byName) {
      rows.push([total.businessId, line.name, line.jobs, dollars(line.cents)]);
    }
  }
  return {
    name: "Summary",
    columns: ["Business", "Technician", "Jobs", "Amount"],
    rows,
    formats: { Amount: MONEY_FORMAT },
  };
}

export interface ExportJobsDeps {
  searchJobs: JobListPort;
  timeZones: TimeZoneRepo;
  sheets: SheetPort;
  audit: AuditLog;
}

/** Every page of the list for these filters; null when it holds too many jobs for one file. */
async function readList(searchJobs: JobListPort, userId: string, filters: JobFilters) {
  const items: JobListItem[] = [];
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
      if (countOf(totals) > EXPORT_MAX_JOBS) return null;
    }
    items.push(...read.value.items);
    cursor = read.value.nextCursor ?? undefined;
  } while (cursor !== undefined);
  return { items, totals };
}

const countOf = (totals: JobSearchPage["totals"]) => totals.reduce((sum, t) => sum + t.jobs, 0);

export const exportJobs =
  (deps: ExportJobsDeps) =>
  async (
    userId: string,
    filters: JobFilters,
  ): Promise<Result<JobsExport, "export_too_large" | "not_found">> => {
    const list = await readList(deps.searchJobs, userId, filters);
    if (list === null) return err("export_too_large");
    const { items, totals } = list;

    const zones = new Map<string, string>();
    for (const { businessId } of totals) {
      const zone = await deps.timeZones.read(userId, businessId);
      if (zone === null) return err("not_found");
      zones.set(businessId, zone);
    }

    const file = await deps.sheets.write({
      sheets: [jobsSheet(items, zones, totals.length > 1), summarySheet(items, totals)],
    });

    // One entry per business in the file; only the count, no personal value.
    const exportId = randomUUID();
    for (const total of totals) {
      await deps.audit.record({
        businessId: total.businessId,
        actorUserId: userId,
        action: "export.run",
        tableName: "jobs.jobs",
        rowId: exportId,
        before: null,
        after: { jobs: total.jobs },
        device: null,
      });
    }

    return ok({
      fileBase64: Buffer.from(file).toString("base64"),
      mimeType: XLSX_MIME_TYPE,
      jobs: countOf(totals),
      totals,
    });
  };
