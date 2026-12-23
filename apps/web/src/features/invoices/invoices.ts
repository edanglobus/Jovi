// What the invoice page and card say and show, without React (B336).
import {
  type BusinessAddress,
  type Cents,
  DEFAULT_LOCALE,
  ESTIMATE_NUMBER_PREFIX,
  formatDate,
  formatMoney,
  formatTime,
  type Invoice,
  type InvoiceStatus,
  taxPercentText,
} from "@jovi/shared";
import type { BadgeTone } from "@jovi/ui/web";
import { type TextKey, t } from "../../i18n";

/** The job's invoice as read. `current`: the paid version, else the newest; null: none yet. */
export type HeldInvoice = { current: Invoice | null; others: Invoice[] };

export const versionsOf = (held: HeldInvoice | null | undefined): Invoice[] =>
  held?.current ? [held.current, ...held.others] : [];

/** An answer takes the place of the version it is about; a newer one becomes the current one. */
export function withAnswer(held: HeldInvoice, answer: Invoice): HeldInvoice {
  const { current } = held;
  const rest = versionsOf(held).filter((one) => one.id !== answer.id);
  if (!current || current.id === answer.id || answer.version > current.version) {
    return { current: answer, others: rest };
  }
  return { current, others: [...rest.filter((one) => one.id !== current.id), answer] };
}

/** The version made after `invoice`, when it was read. */
export const newerOf = (held: HeldInvoice, invoice: Invoice): Invoice | null =>
  versionsOf(held).find((one) => one.previousVersionId === invoice.id) ?? null;

/** The version a draft fixes: it may be unpaid, or its email may have failed. */
export const fixedBy = (held: HeldInvoice, invoice: Invoice): Invoice | null =>
  (invoice.status === "draft" &&
    versionsOf(held).find((one) => one.id === invoice.previousVersionId)) ||
  null;

/** An erase takes the address it went to; a draft never had one, but its customer is read live. */
const isErased = ({
  status,
  sentTo,
  billTo,
}: Pick<Invoice, "status" | "sentTo" | "billTo">): boolean =>
  (status === "draft" ? billTo : sentTo) === null;

export type InvoiceAction = "send" | "pdf" | "resend" | "revise" | "pay" | "undo";

/** What a version offers, in the order shown. Display only: the API decides. */
export function invoiceActions(
  invoice: Pick<Invoice, "status" | "wentOutPaid" | "sentTo" | "billTo">,
  { jobCanceled, canUndo, hasNewer }: { jobCanceled: boolean; canUndo: boolean; hasNewer: boolean },
): InvoiceAction[] {
  const { status, wentOutPaid } = invoice;
  if (status === "draft") return jobCanceled || isErased(invoice) ? [] : ["send"];
  // The PDF, an email and a new version all hold the customer's details.
  const withDetails = (): InvoiceAction[] => {
    if (isErased(invoice)) return [];
    if (status === "replaced") return ["pdf"];
    if (!wentOutPaid) return ["pdf", "resend"];
    return jobCanceled || hasNewer ? ["pdf"] : ["pdf", "revise"];
  };
  if (status === "sent") return [...withDetails(), "pay"];
  return status === "paid" && canUndo ? [...withDetails(), "undo"] : withDetails();
}

/** Its PDF says paid though it isn't; not said once nobody can open that PDF. */
export const pdfSaysPaid = (invoice: Invoice): boolean => invoice.wentOutPaid && !isErased(invoice);

export const invoiceHref = (jobId: string): string => `/jobs/${encodeURIComponent(jobId)}/invoice`;

export const moneyText = (cents: number): string => formatMoney(cents as Cents);

/** "Dec 22, 2026" by the business's day. */
export const dayText = (at: string, timeZone: string): string =>
  formatDate(at, { locale: DEFAULT_LOCALE, timeZone, show: "date" });

export const STATUS_TONES: Record<InvoiceStatus, BadgeTone> = {
  draft: "neutral",
  sent: "warning",
  paid: "success",
  replaced: "neutral",
};

/** "100 Congress Ave, Austin, TX 78701". */
export function addressText(address: BusinessAddress): string {
  const { street, unit, city, region, postalCode } = address;
  return `${unit ? `${street} ${unit}` : street}, ${city}, ${region} ${postalCode}`;
}

/** Under the title: which version, and when and to whom it was sent. */
export function subtitleText(invoice: Invoice, hasVersions: boolean, timeZone: string): string {
  const { status, version, sentAt, sentTo } = invoice;
  const sent = () => {
    if (!sentAt) return t("invoices.notSent");
    const day = dayText(sentAt, timeZone);
    return sentTo ? t("invoices.sentTo", { day, email: sentTo }) : t("invoices.sentOn", { day });
  };
  return [
    hasVersions ? t("invoices.version", { version }) : null,
    sent(),
    status === "sent" ? t("invoices.dueOnReceipt") : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** The API's amounts, never added up here. */
export function totalsText(invoice: Invoice) {
  const { subtotalCents, taxBasisPoints, taxCents, totalCents, status } = invoice;
  const tax = {
    label: t("invoices.tax", { rate: taxPercentText(taxBasisPoints) }),
    value: moneyText(taxCents),
  };
  return [
    { label: t("invoices.subtotal"), value: moneyText(subtotalCents) },
    ...(taxCents === 0 ? [] : [tax]),
    {
      label: status === "sent" ? t("invoices.totalDue") : t("invoices.total"),
      value: moneyText(totalCents),
      strong: true,
    },
  ];
}

/** What happened to this version, newest first. Only what the API answers. */
export function historyOf(invoice: Invoice, timeZone: string): { what: string; when: string }[] {
  const { paidAt, emailFailedAt, sentAt, createdAt, estimateNumber } = invoice;
  const made =
    estimateNumber === null
      ? t("invoices.made")
      : t("invoices.madeFrom", { number: `${ESTIMATE_NUMBER_PREFIX}${estimateNumber}` });
  const events = [
    { what: t("invoices.status.paid"), at: paidAt },
    { what: t("invoices.emailFailed"), at: emailFailedAt },
    { what: t("invoices.emailed"), at: sentAt },
    { what: made, at: createdAt },
  ];
  const zone = { locale: DEFAULT_LOCALE, timeZone };
  return (
    events
      .flatMap(({ what, at }) => (at ? [{ what, at }] : []))
      // Two at the same time (sent as paid) keep the order above.
      .sort((one, other) => Date.parse(other.at) - Date.parse(one.at))
      .map(({ what, at }) => ({
        what,
        when: t("invoices.when", {
          day: formatDate(at, { ...zone, show: "monthDay" }),
          time: formatTime(at, zone),
        }),
      }))
  );
}

/** Refusals after which the invoice is read again: why nothing happened, in one line. */
const REFUSALS: Record<string, TextKey> = {
  invoice_paid: "invoices.refused.paid",
  invoice_replaced: "invoices.refused.replaced",
  invoice_not_paid: "invoices.refused.notPaid",
  invoice_frozen: "invoices.refused.frozen",
  invoice_draft: "invoices.refused.draft",
  not_newest: "invoices.refused.notNewest",
  job_canceled: "invoices.refused.jobCanceled",
  sent_as_paid: "invoices.refused.sentAsPaid",
  permission_denied: "invoices.refused.noAccess",
  no_business: "invoices.refused.noAccess",
  not_found: "invoices.refused.notFound",
};
export const refusalText = (code: string | null): string | null => {
  const key = code === null ? undefined : REFUSALS[code];
  return key ? t(key) : null;
};

/** Why an open check did not go through; it stays open, as nothing about the invoice changed. */
const CHECK_PROBLEMS: Record<string, TextKey> = {
  no_customer_email: "invoices.problem.noEmail",
  no_business_address: "invoices.problem.noAddress",
  no_lines: "invoices.problem.noLines",
  rate_limited: "invoices.limited",
};
export const checkProblem = (code: string | null): string =>
  t(CHECK_PROBLEMS[code ?? ""] ?? "invoices.problem.failed");
