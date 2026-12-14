// What the ledger's use cases need from the outside. Adapters implement these.
import type { Balance, LedgerEntry } from "@jovi/shared";

/** A line with the database's own time text, for the next page's cursor. */
export interface PagedEntry {
  entry: LedgerEntry;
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
