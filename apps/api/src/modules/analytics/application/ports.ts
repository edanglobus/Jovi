// What the analytics module needs from outside: month numbers, the job list, time zones, files.
import type {
  CallAgain,
  CancelKind,
  GetStarted,
  HistoryMonths,
  JobFilters,
  JobListItem,
  JobSearch,
  JobSearchPage,
  LedgerEntry,
  MonthBreakdowns,
  MonthByArea,
  MonthInsights,
  OwnerInsights,
  OwnJobPay,
  Result,
  ReturningCustomers,
  Settlement,
  SettleUp,
  SettleUpJob,
  TechPay,
} from "@jovi/shared";
import type { FirstJobs } from "../domain/came-back";
import type { SentEstimate, UnpaidDay } from "../domain/money-to-act-on";
import type { Sums } from "../domain/numbers";
import type { OwnDay, OwnSums, PayType } from "../domain/own-pay";
import type { BusyBlock } from "../domain/titles";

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

/** The raw sums of one month, of the business or one tech (analytics.owner_insights). Any order. */
export interface OwnerSums {
  timeZone: string;
  month: string;
  isRunning: boolean;
  throughDay: number;
  /** The business's default tech percent; null: none set. */
  businessPercent: number | null;
  /** null: the whole business. */
  tech: OwnerInsights["tech"];
  /** Only days with a closed job. */
  days: (Sums & { day: number; keptUnknownJobs?: number | undefined })[];
  /** The whole month before. */
  beforeDays: (Sums & { day: number; keptUnknownJobs?: number | undefined })[];
  /** The month and the 5 before, zeros for an empty one. */
  months: (Sums & { month: string; keptUnknownJobs?: number | undefined })[];
  jobTypes: {
    jobTypeId: string;
    name: string;
    jobsDone: number;
    chargedCents: number;
    keptCents: number;
    keptUnknownJobs?: number | undefined;
    /** The other techs' jobs of this type; 0 for the whole business. */
    othersJobsDone: number;
    othersChargedCents: number;
  }[];
  /** Every tech of the business, also when one tech was asked. techId null: jobs with no tech. */
  techs: (Sums & { techId: string | null; name: string | null })[];
  /** Blocks with a job only. */
  busy: BusyBlock[];
  gotAway: {
    reason: Exclude<CancelKind, "made_by_mistake">;
    jobs: number;
    quotedCents: number;
    jobsWithoutPrice: number;
  }[];
  areas: {
    area: string | null;
    jobsDone: number;
    chargedCents: number;
    keptCents: number;
    keptUnknownJobs?: number | undefined;
  }[];
  leadSources: OwnerInsights["leadSources"]["rows"];
  payments: (OwnerInsights["payments"]["rows"][number] & {
    paidTo: "tech" | "business" | null;
  })[];
  /** Open jobs that start this month, with the percents a close would pick from. */
  booked: {
    day: number;
    quotedPriceCents: number | null;
    jobPercent: number | null;
    jobTypePercent: number | null;
    techPercent: number | null;
    /** The job's own tax rate, and if the business splits the tax. Left out by a database from before B721. */
    taxBasisPoints?: number | null | undefined;
    techSharesTax?: boolean | undefined;
  }[];
  /** The tax of the month's done jobs (B721); null for one tech. */
  taxToHandOverCents?: number | null | undefined;
  /** Imported jobs of the month whose kept money is not known (B855). */
  keptUnknownJobs?: number | undefined;
  /** Jobs done ever by the business. */
  jobsEver: number;
  /** All of them while there are few; empty after that. closedAt is an ISO time in UTC. */
  firstJobs: (NonNullable<OwnerInsights["firstJobs"]>["jobs"][number] & { chargedCents: number })[];
}

export interface OwnerInsightsRepo {
  /**
   * One month (null: the business's current month) of the business or one tech (null: everyone).
   * not_found: not a member, or a tech who never was one. No analytics.view_all, live: 42501.
   */
  read(
    userId: string,
    ask: { businessId: string; month: string | null; techId: string | null },
  ): Promise<Result<OwnerSums, "not_found" | "future_month">>;
}

/** The raw sums of "Customers who come back" (analytics.returning_customers). */
export interface ReturningSums
  extends Pick<
    OwnerSums,
    "timeZone" | "month" | "isRunning" | "throughDay" | "businessPercent" | "jobsEver" | "booked"
  > {
  /** Only days with a done job: one row for past customers' jobs, one for new ones. */
  days: CustomerDay[];
  /** The whole month before. */
  beforeDays: CustomerDay[];
  /** The month and the 5 before, oldest first, zeros for an empty one. */
  months: ReturningCustomers["newAndReturning"]["months"];
  /** First jobs of the rate's months, by type and by tech. Any order. */
  jobTypes: (FirstJobs & { id: string; name: string })[];
  techs: FirstJobs[];
  /** Customers to call again today, whatever the month. */
  callAgain: number;
  /** Most jobs first; null: the caller may not see customers. */
  bestCustomers: NonNullable<ReturningCustomers["bestCustomers"]>["rows"] | null;
}
interface CustomerDay {
  day: number;
  cameBack: boolean;
  jobsDone: number;
  chargedCents: number;
  keptCents: number;
  keptUnknownJobs?: number | undefined;
}

export interface ReturningCustomersRepo {
  /**
   * One month (null: the business's current month). not_found: not a member. No
   * analytics.view_all, live: 42501. No customer.view, live: bestCustomers null.
   */
  read(
    userId: string,
    ask: { businessId: string; month: string | null },
  ): Promise<Result<ReturningSums, "not_found" | "future_month">>;
  /** not_found: not a member. No customer.view or no analytics.view_all, live: 42501. */
  callAgain(userId: string, businessId: string): Promise<Result<CallAgain, "not_found">>;
}

/** The raw sums of analytics.money_to_act_on, as of today. */
export interface MoneySums {
  timeZone: string;
  /** One per day of age, any order. */
  unpaidDays: UnpaidDay[];
  /** The last sent ones, one per job, at most MAX_ESTIMATES_COUNTED. */
  estimates: SentEstimate[];
}

export interface MoneyToActOnRepo {
  /** not_found: not a member. No analytics.view_all, live: 42501. */
  read(userId: string, businessId: string): Promise<Result<MoneySums, "not_found">>;
}

/** The raw sums of a tech's own month (analytics.own_month). Any order. */
export interface OwnMonthSums
  extends Pick<
    OwnerSums,
    "timeZone" | "month" | "isRunning" | "throughDay" | "businessPercent" | "booked"
  > {
  /** Their own percent now; null: none set. */
  techPercent: number | null;
  /** They own the business: a close gives them no share (B641). */
  techOwns: boolean;
  /** Only days with a closed job. */
  days: OwnDay[];
  /** The whole month before. */
  beforeDays: OwnDay[];
  /** The month and the 5 before, zeros for an empty one. */
  months: (OwnSums & { month: string })[];
  jobTypes: PayType[];
  /** Jobs done ever by the tech in this business. */
  jobsEver: number;
  /** All of them while there are few; empty after that. */
  firstJobs: OwnJobPay[];
}

/** The done jobs of a tech's own week (analytics.own_week). Any order. */
export interface OwnWeekSums {
  timeZone: string;
  /** Monday and Sunday. */
  from: string;
  to: string;
  isRunning: boolean;
  through: string;
  jobs: (OwnJobPay & { day: string })[];
  /** The whole week before, only days with a done job. */
  beforeDays: { day: string; earningsCents: number; jobsDone: number }[];
}

/** Always the caller's own pay. not_found: not a member. No balance.view_own, live: 42501. */
export interface OwnPayRepo {
  /** One month; null: the business's current month. */
  month(
    userId: string,
    ask: { businessId: string; month: string | null },
  ): Promise<Result<OwnMonthSums, "not_found" | "future_month">>;
  /** The week that holds `day`; null: today there. */
  week(
    userId: string,
    ask: { businessId: string; day: string | null },
  ): Promise<Result<OwnWeekSums, "not_found" | "future_week">>;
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
    taxCents?: number | null | undefined;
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

/** `isCopy`: another business sent the job, and its customer stays theirs (B661). */
export type ExportedJob = JobListItem & { isCopy?: true };

/** What the exports read of a page: the job list row, not the quote and notes the API adds (B580). */
export type JobListPage = Omit<JobSearchPage, "items"> & { items: ExportedJob[] };

/** The job list as the jobs module answers it (its door's searchJobs), for the export. */
export type JobListPort = (
  userId: string,
  input: JobSearch,
) => Promise<Result<JobListPage, "bad_cursor">>;

/** The caller's businesses by name, as the identity module answers them (its listMyBusinesses). */
export type BusinessNamesPort = (userId: string) => Promise<{ id: string; name: string }[]>;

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

// Large job-list exports on the queue (B173). Spec: agent-os/specs/2026-12-20-1910-large-export-queue

/** A saved export row as the database keeps it; the API works out failed and expired. */
export interface SavedExportRow {
  id: string;
  businessId: string;
  requestedBy: string;
  state: "building" | "ready" | "failed";
  jobs: number;
  createdAt: string;
  readyAt: string | null;
  storagePath: string | null;
}

export type StartExportAnswer =
  | { outcome: "started"; export: SavedExportRow }
  | { outcome: "taken" | "too_many" };

/** What the queue handler needs to build the file as the person who asked. */
export interface ExportToBuild {
  state: SavedExportRow["state"];
  requestedBy: string;
  /** The queue body without its id; null once the export ended. */
  filters: unknown;
  jobs: number;
}

/** The analytics.exports functions (migration 20261220204100). */
export interface SavedExportsRepo {
  /** As the caller: saves the row and queues its item. No export.run, live: 42501. */
  start(
    userId: string,
    request: { businessId: string; exportId: string; filters: JobFilters; jobs: number },
  ): Promise<StartExportAnswer>;
  /** As the caller: their own export while they hold export.run, else null. */
  read(userId: string, businessId: string, exportId: string): Promise<SavedExportRow | null>;
  /** No caller (queue worker). null: no such export. */
  toBuild(businessId: string, exportId: string): Promise<ExportToBuild | null>;
  /**
   * As the requester, before the file is saved: the export's one export.run audit row (LE14).
   * Keyed on the export id, so a queue retry writes no second row. No export.run now: 42501.
   */
  recordRun(userId: string, businessId: string, exportId: string, jobs: number): Promise<void>;
  /**
   * No caller: ready, filters cleared, one export_ready notice. Past EXPORT_GIVE_UP_MINUTES it
   * fails instead (the API already shows failed). Safe to repeat; answers the state it ends in.
   */
  finish(
    businessId: string,
    exportId: string,
    sizeBytes: number,
  ): Promise<"building" | "ready" | "failed" | "not_found">;
  /** No caller: failed, filters cleared. Safe to repeat. */
  fail(businessId: string, exportId: string): Promise<void>;
}

/** Where a saved export's file lives in Storage. */
export interface ExportFileTarget {
  bucket: string;
  path: string;
}

/**
 * Why Storage did not sign. refused: answered as not found. unavailable: try again. Only the
 * step and status, never a url, token or answer body, so it is safe to log.
 */
export interface ExportSignFailure {
  reason: "refused" | "unavailable";
  step: string;
  status: number | undefined;
}

export type ExportLink =
  | { ok: true; link: { url: string; expiresAt: string } }
  | { ok: false; failure: ExportSignFailure };

/** Signs a read link with the caller's own token (Storage RLS: analytics.may_read_export). */
export interface ExportLinkSigner {
  read(target: ExportFileTarget, accessToken: string, seconds: number): Promise<ExportLink>;
}

/** Saves the built file with the secret key; only the queue handler gets it (ADR 0015). Throws. */
export interface ExportFileWriter {
  save(target: ExportFileTarget, bytes: Uint8Array, signal: AbortSignal): Promise<void>;
}

/** The get started checklist (B329). null: not a member now. The database raises 42501 without
 * business.manage, checked live. */
export interface GetStartedRepo {
  read(userId: string, businessId: string): Promise<GetStarted | null>;
  /** Only the steps this owner needs: working alone, not the two about techs (B537). */
  readNeeded(userId: string, businessId: string): Promise<GetStarted | null>;
  /** As readNeeded, plus the business's address (B994). */
  readWithAddress(userId: string, businessId: string): Promise<GetStarted | null>;
  /** Hides it for the business; hiding again changes nothing. Answers the checklist. */
  hide(userId: string, businessId: string): Promise<GetStarted | null>;
  /** Continue in setup (B471): the first step is done. Confirming again changes nothing. */
  confirmSetup(userId: string, businessId: string): Promise<GetStarted | null>;
}
