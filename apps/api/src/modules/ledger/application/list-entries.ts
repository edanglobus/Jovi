// A tech's ledger lines, a page at a time (F5). Spec: agent-os/specs/2026-12-14-0600-ledger-balance,
// 2026-12-15-0142-ledger-line-labels (each line with its job type name)
import { err, type ListedLedgerEntry, ok, type Result } from "@jovi/shared";
import { decodeCursor, pageOfRows } from "../../../platform/cursor";
import type { LedgerRepo } from "./ports";

export interface ListEntriesInput {
  businessId: string;
  techId: string;
  limit: number;
  cursor?: string | undefined;
}

export type ListEntriesError = "bad_cursor" | "not_found";

export const listLedgerEntries =
  ({ ledger }: { ledger: LedgerRepo }) =>
  async (
    userId: string,
    input: ListEntriesInput,
  ): Promise<
    Result<{ items: ListedLedgerEntry[]; nextCursor: string | null }, ListEntriesError>
  > => {
    const before = input.cursor === undefined ? null : decodeCursor(input.cursor);
    if (input.cursor !== undefined && before === null) return err("bad_cursor");
    // One row more than asked tells whether another page follows.
    const page = await ledger.entriesPage(userId, {
      businessId: input.businessId,
      techId: input.techId,
      before,
      rows: input.limit + 1,
    });
    if (page.outcome === "not_found") return err("not_found");
    return ok(
      pageOfRows(
        page.entries.map((line) => ({ at: line.at, id: line.entry.id, value: line.entry })),
        input.limit,
      ),
    );
  };
