// A tech's ledger lines, a page at a time (F5). Spec: agent-os/specs/2026-12-14-0600-ledger-balance
import { err, type LedgerEntry, ok, type Result } from "@jovi/shared";
import { decodeCursor, encodeCursor } from "../../../platform/cursor";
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
  ): Promise<Result<{ items: LedgerEntry[]; nextCursor: string | null }, ListEntriesError>> => {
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
    const shown = page.entries.slice(0, input.limit);
    const last = shown.at(-1);
    const more = page.entries.length > input.limit && last !== undefined;
    return ok({
      items: shown.map((line) => line.entry),
      nextCursor: more ? encodeCursor(last.at, last.entry.id) : null,
    });
  };
