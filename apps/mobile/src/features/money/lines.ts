// The words of one ledger line under the balance (F5, B91). The API's cents are shown as they
// are, signed from the tech's side. Spec: agent-os/specs/2026-12-14-2034-tech-ledger-lines
import {
  type Cents,
  type DateFormat,
  formatDate,
  formatMoney,
  type LedgerEntry,
} from "@jovi/shared";
import { t } from "../../i18n";

export type LedgerLine = { title: string; date: string; amount: string };

// U+2212, the real minus sign the design uses (acceptance.md), not a hyphen.
const MINUS = "−";

export function ledgerLine(entry: LedgerEntry, zone: DateFormat): LedgerLine {
  const money = formatMoney(Math.abs(entry.cents) as Cents);
  const sign = entry.cents > 0 ? "+" : entry.cents < 0 ? MINUS : "";
  return {
    title: t(`money.lines.${entry.kind}`),
    date: formatDate(entry.createdAt, { ...zone, show: "date" }),
    amount: `${sign}${money}`,
  };
}
