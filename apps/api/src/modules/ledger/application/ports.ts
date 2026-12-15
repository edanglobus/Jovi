// What the ledger's use cases need from the outside. Adapters implement these.
import type { Balance, LedgerEntry, ListedLedgerEntry, Settlement } from "@jovi/shared";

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
  balances(userId: string, businessId: string): Promise<Balance[]>;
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
  | { outcome: "nothing_to_settle" | "reused" };

export interface SettlementsRepo {
  /** ledger.close_settlement with the Idempotency-Key in the same transaction. */
  close(
    userId: string,
    request: { businessId: string; techId: string; key: string; requestHash: string },
  ): Promise<CloseSettlementOutcome>;
  /** ledger.settlements_page: newest first; another tech's need balance.view_all. */
  page(userId: string, request: SettlementsPageRequest): Promise<SettlementsPageOutcome>;
  /** ledger.settlement_view: null when the caller may not see it. */
  view(userId: string, businessId: string, settlementId: string): Promise<SettlementView | null>;
}

/** The job's tech and percents for a done close; nothing is written. */
export type PreviewViewOutcome =
  | {
      outcome: "ready";
      techId: string;
      techPercent: number | null;
      businessPercent: number | null;
      jobPercent: number | null;
    }
  | { outcome: "not_found" | "illegal" };

export interface ClosePreviewRepo {
  /** ledger.close_preview_view: the same check close runs. */
  view(userId: string, businessId: string, jobId: string): Promise<PreviewViewOutcome>;
}
