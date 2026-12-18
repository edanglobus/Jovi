// The words of one ledger line under the balance (F5, B91). The API's cents are shown as they
// are, signed from the tech's side. A line names its job type when it has one (B142).
// Spec: agent-os/specs/2026-12-14-2034-tech-ledger-lines, 2026-12-15-0142-ledger-line-labels
import {
  type Cents,
  type DateFormat,
  formatDate,
  formatMoney,
  type ListedLedgerEntry,
} from "@jovi/shared";
import { t } from "../../i18n";

export type LedgerLine = { title: string; detail: string; amount: string };

// U+2212, the real minus sign the design uses (acceptance.md), not a hyphen.
const MINUS = "−";

export function ledgerLine(entry: ListedLedgerEntry, zone: DateFormat): LedgerLine {
  const money = formatMoney(Math.abs(entry.cents) as Cents);
  const sign = entry.cents > 0 ? "+" : entry.cents < 0 ? MINUS : "";
  const date = formatDate(entry.createdAt, { ...zone, show: "date" });
  const type = entry.jobTypeName;
  // A job line is titled by its type; a correction keeps its words and names the type beside the date.
  if (entry.kind === "job") {
    return { title: type ?? t("money.lines.job"), detail: date, amount: `${sign}${money}` };
  }
  return {
    title: t("money.lines.correction"),
    detail: type === null ? date : t("money.lines.detail", { type, date }),
    amount: `${sign}${money}`,
  };
}
