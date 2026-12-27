import type { LedgerEntry, ListedLedgerEntry } from "@jovi/shared";
import { DrawerMoneyRows } from "@jovi/ui/web";
import { lineOf } from "../money";

/** Ledger lines worded and signed as on the phone (v0-acceptance F5 "same lines"). */
export function LineList({
  entries,
  timeZone,
  balanceCents,
}: {
  entries: (LedgerEntry & Partial<ListedLedgerEntry>)[];
  timeZone: string;
  /** What the lines add up to. */
  balanceCents: number;
}) {
  return (
    <DrawerMoneyRows
      rows={entries.map((entry) => {
        const { title, detail, amount } = lineOf(entry, timeZone, balanceCents);
        return { key: entry.id, title, line: detail, amount };
      })}
    />
  );
}
