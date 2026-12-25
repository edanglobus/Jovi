// What the ledger's use cases need from the outside. Adapters implement these.
import type {
  FixReason,
  FixRequest,
  JobLine,
  JobsToSettle,
  LedgerEntry,
  ListedBalance,
  ListedLedgerEntry,
  Settlement,
} from "@jovi/shared";

/** A line with the database's own time text, for the next page's cursor. */
export interface PagedEntry {
  entry: ListedLedgerEntry;
  at: string;
}

export interface EntriesRequest {
  businessId: string;
  techId: string;
  /** The row the page starts after; null for the first page. */
  before: { at: string; id: string } | null;
  rows: number;
}

export type EntriesOutcome = { outcome: "ok"; entries: PagedEntry[] } | { outcome: "not_found" };

export interface LedgerRepo {
  /** ledger.balances: every tech with entries, or only the caller, by their actions. */
  balances(userId: string, businessId: string): Promise<ListedBalance[]>;
  /** ledger.entries_page: newest first; another tech's lines need balance.view_all. */
  entriesPage(userId: string, request: EntriesRequest): Promise<EntriesOutcome>;
}

export interface SettlementView {
  settlement: Settlement;
  entries: LedgerEntry[];
}

export interface SettlementsPageRequest {
  businessId: string;
  techId: string;
  before: { at: string; id: string } | null;
  rows: number;
}

export type SettlementsPageOutcome =
  | { outcome: "ok"; settlements: { settlement: Settlement; at: string }[] }
  | { outcome: "not_found" };

export type CloseSettlementOutcome =
  | { outcome: "closed" | "repeat"; settlement: Settlement }
  | { outcome: "nothing_to_settle" | "balance_changed" | "reused" };

export interface SettlementsRepo {
  /** ledger.close_settlement with the Idempotency-Key in the same transaction. */
  close(
    userId: string,
    request: {
      businessId: string;
      techId: string;
      /** The balance the person confirmed; missing from older apps, then nothing is compared. */
      seenBalanceCents?: number | undefined;
      key: string;
      requestHash: string;
    },
  ): Promise<CloseSettlementOutcome>;
  /** ledger.settlements_page: newest first; another tech's need balance.view_all. */
  page(userId: string, request: SettlementsPageRequest): Promise<SettlementsPageOutcome>;
  /** ledger.settlement_view: null when the caller may not see it. */
  view(userId: string, businessId: string, settlementId: string): Promise<SettlementView | null>;
}

export type JobsToSettleOutcome = { outcome: "ok"; list: JobsToSettle } | { outcome: "not_found" };

export interface JobsToSettleRepo {
  /** ledger.jobs_to_settle: every job with open money, at most `perGroup` listed per group. */
  list(userId: string, businessId: string, perGroup: number): Promise<JobsToSettleOutcome>;
}

/** The job's tech and percents for a done close; nothing is written. */
export type PreviewViewOutcome =
  | {
      outcome: "ready";
      techId: string;
      techPercent: number | null;
      businessPercent: number | null;
      jobPercent: number | null;
      /** The newest version of the job's type (B298); beats the tech's percent. */
      jobTypePercent: number | null;
    }
  | { outcome: "not_found" | "illegal" };

export interface ClosePreviewRepo {
  /** ledger.close_preview_view: the same check close runs. */
  view(userId: string, businessId: string, jobId: string): Promise<PreviewViewOutcome>;
}

/** A tech's own done job: anything else is not_found (not theirs) or illegal (not done). */
export type JobLineOutcome =
  | { outcome: "ok"; line: JobLine }
  | { outcome: "not_found" | "illegal" };

export type AskFixOutcome =
  | { outcome: "asked" | "repeat"; fixRequest: FixRequest }
  | { outcome: "fix_already_asked" | "not_found" | "illegal" | "reused" };

export interface FixRequestsPageRequest {
  businessId: string;
  state: "open" | "all";
  before: { at: string; id: string } | null;
  rows: number;
}

export interface FixRequestsRepo {
  /** ledger.job_line: the caller's line for one done job of theirs. */
  jobLine(userId: string, businessId: string, jobId: string): Promise<JobLineOutcome>;
  /** ledger.ask_fix with the Idempotency-Key in the same transaction. */
  ask(
    userId: string,
    request: {
      businessId: string;
      jobId: string;
      reason: FixReason;
      note: string | null;
      key: string;
      requestHash: string;
    },
  ): Promise<AskFixOutcome>;
  /** ledger.fix_requests_page: newest first; every tech's with balance.view_all. */
  page(
    userId: string,
    request: FixRequestsPageRequest,
  ): Promise<{ fixRequest: FixRequest; at: string }[]>;
}
