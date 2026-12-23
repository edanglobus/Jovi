// The invoice PDF in words (B410): only frozen values, so the same invoice and
// paid mark always give the same document. No customer email or phone: a tech may open it (B124).
import {
  formatDate,
  formatMoney,
  formatUsPhone,
  type PaymentMethod,
  type PhoneE164,
} from "@jovi/shared";
import type { InvoiceDocument, InvoiceToEmail } from "./ports";

/** The day (`yyyy-mm-dd`, the business's own) and the method a PDF says it was paid. */
export interface PaidMark {
  on: string;
  with: PaymentMethod;
}

const methodWords: Record<PaymentMethod, string> = {
  cash: "Cash",
  card: "Card",
  check: "Check",
  zelle: "Zelle",
  venmo: "Venmo",
};

/** "Dec 22, 2026": issuedOn is already the business's own day. */
const dayText = (day: string) =>
  formatDate(`${day}T00:00:00Z`, { locale: "en-US", timeZone: "UTC", show: "date" });

/** "(512) 555-0100", as in the design. */
const phoneText = (phone: string) => formatUsPhone(phone as PhoneE164).replace(/^\+1 /, "");

function addressLines({
  street,
  unit,
  city,
  region,
  postal_code,
}: InvoiceToEmail["business"]["address"]) {
  return [unit ? `${street}, ${unit}` : street, `${city}, ${region} ${postal_code}`];
}

/** What the invoice said when it was sent: paid that same day, or due (null). */
export const paidWhenSent = ({ issuedOn, paidWith }: InvoiceToEmail): PaidMark | null =>
  paidWith && { on: issuedOn, with: paidWith };

export function invoiceDocument(invoice: InvoiceToEmail, paid: PaidMark | null): InvoiceDocument {
  const { business } = invoice;
  const date = dayText(invoice.issuedOn);
  const phone = business.phone && phoneText(business.phone);
  const tax = {
    label: `Tax ${invoice.taxBasisPoints / 100}%`,
    value: formatMoney(invoice.taxCents),
  };
  return {
    business: { name: business.name, address: addressLines(business.address), phone },
    number: `No. ${invoice.number}`,
    date,
    billTo: [invoice.customerName, invoice.jobAddress].filter((part) => part !== null),
    lines: invoice.lines.map((line) => ({
      text: line.text,
      quantity: String(line.quantity),
      unit: formatMoney(line.unitCents),
      total: formatMoney(line.totalCents),
    })),
    sums: [
      { label: "Subtotal", value: formatMoney(invoice.subtotalCents) },
      ...(invoice.taxBasisPoints > 0 ? [tax] : []),
      { label: paid ? "Total" : "Total due", value: formatMoney(invoice.totalCents) },
    ],
    note: invoice.note,
    status: paid ? `Paid ${dayText(paid.on)} · ${methodWords[paid.with]}` : "Due on receipt",
    questions: phone && `Questions? Call ${phone}.`,
    madeAt: invoice.sentAt,
  };
}
