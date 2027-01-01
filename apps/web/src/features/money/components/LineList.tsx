import type { LedgerEntry, ListedLedgerEntry } from "@jovi/shared";
import { DrawerMoneyRows } from "@jovi/ui/web";
import { lineOf } from "../money";

/** Ledger lines worded and signed as on the phone (v0-acceptance F5 "same lines"). */
export function LineList({
  entries,
  timeZone,
  balanceCents,
  first = null,
  total,
}: {
  entries: (LedgerEntry & Partial<ListedLedgerEntry>)[];
  timeZone: string;
  /** What the lines add up to. */
  balanceCents: number;
  /** The tech's first name: then the lines say it, not "they" (B958). */
  first?: string | null;
  /** The last row: what they add up to. */
  total?: { title: string; amount: string } | undefined;
}) {
  return (
    <DrawerMoneyRows
      rows={entries.map((entry) => {
        const { title, detail, amount } = lineOf(entry, timeZone, balanceCents, first);
        return { key: entry.id, title, line: detail, amount };
      })}
      total={total}
    />
  );
}
