// What the analytics module needs from outside: month numbers, the job list, time zones, files.
import type {
  HistoryMonths,
  JobSearch,
  JobSearchPage,
  LedgerEntry,
  MonthBreakdowns,
  MonthByArea,
  MonthInsights,
  Result,
  Settlement,
  SettleUp,
  SettleUpJob,
  TechPay,
} from "@jovi/shared";

export interface MonthNumbersRepo {
  /** One month (null: the business's current month) and the month before. Not a member: 42501. */
  read(userId: string, businessId: string, month: string | null): Promise<MonthInsights>;
}

export interface MonthBreakdownsRepo {
  /** One month (null: the business's current month) broken down. Not a member: 42501. */
  read(userId: string, businessId: string, month: string | null): Promise<MonthBreakdowns>;
}

export interface MonthByAreaRepo {
  /** One month (null: the business's current month) by area. Not a member: 42501. */
  read(userId: string, businessId: string, month: string | null): Promise<MonthByArea>;
}

export interface TechPayRepo {
  /**
   * Each tech's pay for one month (null: the business's current month). null when the caller is
   * not a member (checked live). No analytics.view_all, live: 42501.
   */
  read(userId: string, businessId: string, month: string | null): Promise<TechPay | null>;
  /**
   * Keeps the export's audit row (only the tech count). Not a member or no export.run, live:
   * 42501. Called before the file is built, so a removed right gets no file.
   */
  recordExport(userId: string, businessId: string, techs: number): Promise<void>;
}

export interface HistoryMonthsRepo {
  /** Every month of the business, newest first. Not a member: 42501. */
  read(userId: string, businessId: string): Promise<Omit<HistoryMonths, "years">>;
}

/** One settlement as its export needs it (analytics.settlement_export). */
export interface SettlementForExport {
  timeZone: string;
  techName: string | null;
  settlement: Settlement;
  /** Newest first. Cents from the tech's side. */
  moves: { kind: LedgerEntry["kind"]; cents: number; createdAt: string; jobType: string | null }[];
  /** Closed newest first. customerName null when the caller may not see it. */
  jobs: {
    closedAt: string | null;
    jobType: string;
    customerName: string | null;
    amountCents: number | null;
    moveCents: number;
  }[];
}

export interface SettlementExportRepo {
  /** null when the caller may not see the settlement (or it is not in the business). */
  read(
    userId: string,
    businessId: string,
    settlementId: string,
  ): Promise<SettlementForExport | null>;
  /**
   * Keeps the export's audit row (only the job count). No export.run and not the caller's own
   * settlement, live: 42501. Called before the file is built, so a removed right gets no file.
   */
  recordExport(
    userId: string,
    businessId: string,
    settlementId: string,
    jobs: number,
  ): Promise<void>;
}

/** The jobs and compare exports' own audit doors (only the job count, ADR 0011). */
export interface ExportAuditRepo {
  /**
   * One audit row per line, all in one transaction: a refusal in one business keeps no row.
   * No export.run while seeing every job, or not a member, live: 42501. Called before the file.
   */
  recordJobsExport(userId: string, lines: { businessId: string; jobs: number }[]): Promise<void>;
  /** Needs export.run, job.view_all and analytics.view_all, live: else 42501. Before the file. */
  recordCompareExport(userId: string, businessId: string, jobs: number): Promise<void>;
}

/** The job list as the jobs module answers it (its door's searchJobs), for the export. */
export type JobListPort = (
  userId: string,
  input: JobSearch,
) => Promise<Result<JobSearchPage, "bad_cursor">>;

export interface TimeZoneRepo {
  /** IANA zone of a business the caller is in; null when they are not. */
  read(userId: string, businessId: string): Promise<string | null>;
}

/** Same shape as the spreadsheet integration's port, kept here because the application layer may not import integrations (boundaries). */
export type SheetCell = string | number | null;
export interface SheetPort {
  write(workbook: {
    sheets: {
      name: string;
      columns: string[];
      rows: SheetCell[][];
      formats?: Record<string, string>;
    }[];
  }): Promise<Uint8Array>;
}

/** A settle-up row and its closed time as the database wrote it (the cursor keeps it exact). */
export interface SettleUpRow {
  at: string;
  settleUp: SettleUp;
}

/** One job of a settle-up with what the totals add up. */
export interface SettleUpJobRow extends SettleUpJob {
  status: string;
  partsPaidCents: number;
  techShareCents: number | null;
}

export interface SettleUpsRepo {
  /** Newest first after `before`; not_found: not a member now, or another tech's without view_all. */
  page(
    userId: string,
    request: {
      businessId: string;
      techId: string | null;
      before: { at: string; id: string } | null;
      rows: number;
    },
  ): Promise<
    | { outcome: "not_found" }
    | {
        outcome: "ok";
        timeZone: string;
        techs: { techId: string; name: string | null }[];
        rows: SettleUpRow[];
      }
  >;
  /** null when the caller may not see the settlement (or it is not in the business). */
  one(
    userId: string,
    businessId: string,
    settlementId: string,
  ): Promise<{
    timeZone: string;
    closedByName: string | null;
    settleUp: SettleUp;
    jobs: SettleUpJobRow[];
  } | null>;
}
