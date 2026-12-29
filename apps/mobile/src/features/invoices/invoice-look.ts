// What the invoice page says in the new look (B936, design/v4/servlex-look 32, "One invoice"), without React.
import { firstNameOf, type Invoice, isInvoiceErased, taxPercentText } from "@jovi/shared";
import type { FactRow, HistoryEvent } from "@jovi/ui";
import { t } from "../../i18n";
import { centsText, forLine, shortDay } from "../priced";
import type { InvoicePageView } from "./invoice-flow";

/** How it stands, in a few words. */
function standText({ status, paidAt }: Invoice, timeZone: string): string {
  if (status === "sent") return t("invoices.look.notPaid");
  if (status === "paid" && paidAt) {
    return t("invoices.look.paid", { day: shortDay(paidAt, timeZone) });
  }
  return t(`invoices.status.${status}`).toLowerCase();
}

/** A draft is named by its number, a sent one by who it is for. */
export function headOf({ isEditing, newer }: InvoicePageView, shown: Invoice, timeZone: string) {
  const { number, version, billTo } = shown;
  const numbered = t("invoices.numbered", { number });
  if (isEditing) {
    return { title: numbered, line: forLine(billTo?.name, billTo?.address, version) };
  }
  const line = [
    billTo?.name ? numbered : null,
    version > 1 || newer ? t("priced.versionShort", { version }) : null,
    standText(shown, timeZone),
  ];
  return {
    title: billTo?.name ?? numbered,
    line: line.filter(Boolean).join(", "),
    isLineLate: shown.status === "sent",
  };
}

const TOTALS = { sent: "invoices.look.toPay", paid: "invoices.look.paidTotal" } as const;

/** Each item, the tax, and what is to pay. */
export function moneyRows({ lines, taxBasisPoints, taxCents, totalCents, status }: Invoice) {
  const rows: FactRow[] = lines.map(({ text, quantity, unitCents, totalCents: cents }, at) => ({
    key: String(at),
    label:
      quantity === 1
        ? text
        : `${text}, ${t("priced.times", { quantity, price: centsText(unitCents) })}`,
    value: centsText(cents),
  }));
  if (taxCents !== 0) {
    const rate = taxPercentText(taxBasisPoints);
    rows.push({ key: "tax", label: t("priced.taxRate", { rate }), value: centsText(taxCents) });
  }
  const label = t(status === "sent" || status === "paid" ? TOTALS[status] : "priced.total");
  rows.push({ key: "total", label, value: centsText(totalCents), isTotal: true });
  return rows;
}

/** What happened, the newest first. */
export function happened(shown: Invoice, timeZone: string): HistoryEvent[] {
  const { paidAt, paymentMethod, sentAt } = shown;
  const events: HistoryEvent[] = [];
  if (paidAt) {
    events.push({
      key: "paid",
      title: paymentMethod ? t(`invoices.look.paidBy.${paymentMethod}`) : t("invoices.status.paid"),
      time: shortDay(paidAt, timeZone),
      color: "done",
    });
  }
  if (sentAt) {
    events.push({
      key: "sent",
      title: t("priced.happened.sent"),
      time: shortDay(sentAt, timeZone),
      color: "accepted",
    });
  }
  return events;
}

/** "How did Sarah pay $469.81?". */
export function payAsk(name: string | null | undefined, totalCents: number): string {
  const who = firstNameOf(name);
  const amount = centsText(totalCents);
  return who
    ? t("invoices.look.payAsk", { who, amount })
    : t("invoices.look.payAskNoName", { amount });
}

/** Under Send it again: where it went, and when. */
export function sentLine({ sentAt, sentTo }: Invoice, timeZone: string): string | undefined {
  if (!sentAt || !sentTo) return undefined;
  return t("invoices.look.sentTo", { email: sentTo, day: shortDay(sentAt, timeZone) });
}

export const erasedLine = (shown: Invoice): string | null =>
  isInvoiceErased(shown) ? t("invoices.erased") : null;
