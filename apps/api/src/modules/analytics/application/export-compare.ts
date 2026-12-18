// Excel file comparing two months of one business (F12, B239; Edan on issue 262): a Summary sheet
// with both months' numbers and their difference, then each month's done and canceled jobs. The
// numbers come from the same read as getMonthInsights, so the file matches the screen.
// Spec: agent-os/specs/2026-12-18-2130-compare-export
import { randomUUID } from "node:crypto";
import {
  type CompareExport,
  EXPORT_MAX_JOBS,
  err,
  type MonthNumbers,
  monthBounds,
  ok,
  type Result,
  XLSX_MIME_TYPE,
} from "@jovi/shared";
import type { AuditLog } from "../../../platform/audit";
import { countOf, jobsSheet, readList } from "./export-jobs";
import type { JobListPort, MonthNumbersRepo, SheetCell, SheetPort } from "./ports";
import { dollars, MONEY_FORMAT } from "./sheet-cells";

export interface ExportCompareDeps {
  months: MonthNumbersRepo;
  searchJobs: JobListPort;
  sheets: SheetPort;
  audit: AuditLog;
}

export interface CompareAsk {
  businessId: string;
  month: string;
  with: string;
}

type CompareError = "export_too_large" | "permission_denied";

const SHORT_MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");

/** "2026-11" as "Nov 2026". */
const monthName = (month: string) =>
  `${SHORT_MONTHS[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;

const money = (cents: number | null) => (cents === null ? null : dollars(cents));
const percent = (basisPoints: number | null) => (basisPoints === null ? null : basisPoints / 100);
const minus = (a: number | null, b: number | null) => (a === null || b === null ? null : a - b);

/** The Summary's number columns, in the sheet's unit (dollars, jobs, percent). */
const cellsOf = (n: MonthNumbers): (number | null)[] => [
  money(n.revenueCents),
  money(n.businessProfitCents),
  n.jobsDone,
  money(n.averageCents),
  percent(n.cancelRateBasisPoints),
];

/** A minus B, worked out in cents and basis points so no float noise reaches the file. */
const difference = (a: MonthNumbers, b: MonthNumbers): (number | null)[] => [
  money(a.revenueCents - b.revenueCents),
  money(minus(a.businessProfitCents, b.businessProfitCents)),
  a.jobsDone - b.jobsDone,
  money(minus(a.averageCents, b.averageCents)),
  percent(minus(a.cancelRateBasisPoints, b.cancelRateBasisPoints)),
];

function summarySheet(ask: CompareAsk, a: MonthNumbers, b: MonthNumbers) {
  return {
    name: "Summary",
    columns: ["Month", "Revenue", "Business profit", "Jobs", "Avg. ticket", "Cancel rate (%)"],
    rows: [
      [monthName(ask.month), ...cellsOf(a)],
      [monthName(ask.with), ...cellsOf(b)],
      ["Difference", ...difference(a, b)],
    ] satisfies SheetCell[][],
    formats: {
      Revenue: MONEY_FORMAT,
      "Business profit": MONEY_FORMAT,
      "Avg. ticket": MONEY_FORMAT,
    },
  };
}

export const exportCompare =
  (deps: ExportCompareDeps) =>
  async (userId: string, ask: CompareAsk): Promise<Result<CompareExport, CompareError>> => {
    const readA = await deps.months.read(userId, ask.businessId, ask.month);
    const readB = await deps.months.read(userId, ask.businessId, ask.with);
    // Scope own: analytics.view_all is gone (checked live), so no business numbers.
    if (readA.scope !== "business" || readB.scope !== "business") return err("permission_denied");
    const timeZone = readA.timeZone;

    // This month's export rule (B106): done and canceled jobs that start in the month.
    const filtersOf = (month: string) => ({
      businessId: ask.businessId,
      statuses: ["done" as const, "canceled" as const],
      ...monthBounds(month, timeZone),
    });
    const listA = await readList(deps.searchJobs, userId, filtersOf(ask.month));
    if (listA === null) return err("export_too_large");
    const room = EXPORT_MAX_JOBS - countOf(listA.totals);
    const listB = await readList(deps.searchJobs, userId, filtersOf(ask.with), room);
    if (listB === null) return err("export_too_large");

    const zones = new Map([[ask.businessId, timeZone]]);
    const file = await deps.sheets.write({
      sheets: [
        summarySheet(ask, readA.current, readB.current),
        { ...jobsSheet(listA.items, zones, false), name: `Jobs ${monthName(ask.month)}` },
        { ...jobsSheet(listB.items, zones, false), name: `Jobs ${monthName(ask.with)}` },
      ],
    });

    const totals = [...listA.totals, ...listB.totals];
    const jobs = countOf(totals);
    const amountCents = totals.reduce((sum, t) => sum + t.amountCents, 0);

    // Only the count, no personal value.
    await deps.audit.record({
      businessId: ask.businessId,
      actorUserId: userId,
      action: "export.run",
      tableName: "jobs.jobs",
      rowId: randomUUID(),
      before: null,
      after: { jobs },
      device: null,
    });

    return ok({
      fileBase64: Buffer.from(file).toString("base64"),
      mimeType: XLSX_MIME_TYPE,
      month: ask.month,
      with: ask.with,
      jobs,
      totals: [{ businessId: ask.businessId, jobs, amountCents }],
    });
  };
