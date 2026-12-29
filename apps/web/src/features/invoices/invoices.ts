// What the invoice page and card say, without React (B336). The rules are in @jovi/shared (invoice-rules.ts).
import {
  type BusinessAddress,
  createInvoiceRefusal,
  DEFAULT_LOCALE,
  ESTIMATE_NUMBER_PREFIX,
  formatDate,
  formatTime,
  type Invoice,
  type InvoiceLook,
  invoiceRefusal,
  type StepColor,
  taxPercentText,
} from "@jovi/shared";
import type { BadgeTone } from "@jovi/ui/web";
import { type TextKey, t } from "../../i18n";
import { centsText, isNetworkFailure } from "../ui";

/** How an action went, in one line. */
export type LineNotice = { kind: "done" | "refused"; line: string };

/** The other of the page's two screens (an invoice, or none yet) takes over: what to say there. */
export type Arrived = { notice: LineNotice | null };

/**
 * The owner's way to be rid of a version (B591): a draft is deleted, an unpaid one canceled unless a newer
 * one was made. Not in `invoiceActions`, which the phone shows too. Display only: the API decides.
 */
export function cancelOf(
  { status }: Pick<Invoice, "status">,
  { canCancel, hasNewer }: { canCancel: boolean; hasNewer: boolean },
): "cancel" | "delete" | null {
  if (!canCancel) return null;
  if (status === "draft") return "delete";
  return status === "sent" && !hasNewer ? "cancel" : null;
}

/** The job's other invoices: the canceled ones, and the way back to the current one. */
export function otherInvoices(shown: Invoice, current: Invoice): { id: string; number: number }[] {
  const canceled = shown.canceledInvoices ?? [];
  const isListed = canceled.some((one) => one.number === current.number);
  return current.number === shown.number || isListed ? canceled : [current, ...canceled];
}

/** What to say after Mark paid. A repeat answers the invoice as it is now: someone may have undone it. */
export const paidNotice = ({ status, number }: Invoice): LineNotice =>
  status === "paid"
    ? { kind: "done", line: t("invoices.markedPaid", { number }) }
    : { kind: "refused", line: t("invoices.refused.notPaid") };

/** `businessId` only when it isn't the one the page opens by itself (B708). */
export const invoiceHref = (jobId: string, businessId?: string): string =>
  `/jobs/${encodeURIComponent(jobId)}/invoice${businessId ? `?business=${businessId}` : ""}`;

/** "Dec 22, 2026" by the business's day. */
export const dayText = (at: string, timeZone: string): string =>
  formatDate(at, { locale: DEFAULT_LOCALE, timeZone, show: "date" });

export const STATUS_TONES: Record<InvoiceLook, BadgeTone> = {
  draft: "neutral",
  sent: "warning",
  paid: "success",
  replaced: "neutral",
  canceled: "neutral",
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
    label: t("priced.taxRate", { rate: taxPercentText(taxBasisPoints) }),
    value: centsText(taxCents),
  };
  return [
    { label: t("priced.subtotal"), value: centsText(subtotalCents) },
    ...(taxCents === 0 ? [] : [tax]),
    {
      label: status === "sent" ? t("invoices.totalDue") : t("priced.total"),
      value: centsText(totalCents),
      strong: true,
    },
  ];
}

/** `step`: the color of its dot in the new look. */
type InvoiceEvent = { what: string; when: string; step: StepColor };

/** What happened to this version, newest first. Only what the API answers. */
export function historyOf(invoice: Invoice, timeZone: string): InvoiceEvent[] {
  const { canceledAt, paidAt, emailFailedAt, sentAt, createdAt, estimateNumber } = invoice;
  const made =
    estimateNumber === null
      ? t("invoices.made")
      : t("invoices.madeFrom", { number: `${ESTIMATE_NUMBER_PREFIX}${estimateNumber}` });
  const events: { what: string; at: string | null | undefined; step: StepColor }[] = [
    { what: t("invoices.status.canceled"), at: canceledAt, step: "waiting" },
    { what: t("invoices.status.paid"), at: paidAt, step: "done" },
    { what: t("invoices.emailFailed"), at: emailFailedAt, step: "late" },
    { what: t("invoices.emailed"), at: sentAt, step: "accepted" },
    { what: made, at: createdAt, step: "waiting" },
  ];
  const zone = { locale: DEFAULT_LOCALE, timeZone };
  return (
    events
      .flatMap(({ at, ...event }) => (at ? [{ ...event, at }] : []))
      // Two at the same time (sent as paid) keep the order above.
      .sort((one, other) => Date.parse(other.at) - Date.parse(one.at))
      .map(({ what, at, step }) => ({
        what,
        step,
        when: t("invoices.when", {
          day: formatDate(at, { ...zone, show: "monthDay" }),
          time: formatTime(at, zone),
        }),
      }))
  );
}

/** After it the invoice is read again: why nothing happened, in one line. */
export const refusalText = (code: string | null): string | null => {
  const refusal = invoiceRefusal(code);
  return refusal && t(`invoices.refused.${refusal}`);
};

/**
 * The words instead when the job has no invoice left after such a refusal (B591): only a draft can go, so
 * it was deleted. null: the refusal's own words are still true.
 */
export const goneText = (code: string | null): string | null =>
  code === "not_found" || code === "invoice_changed" ? t("invoices.refused.deleted") : null;

/** Why no invoice was made; null when trying again may work. */
export function createRefusalText(code: string | null): string | null {
  const refusal = createInvoiceRefusal(code);
  if (refusal === null) return null;
  if (refusal === "noAccess") return t("invoices.refused.noAccess");
  return t(refusal === "totalTooHigh" ? "priced.totalTooHigh" : `invoices.create.${refusal}`);
}

/** Why an open check did not go through; it stays open, as nothing about the invoice changed. */
const CHECK_PROBLEMS: Record<string, TextKey> = {
  no_customer_email: "invoices.noEmail",
  no_business_address: "invoices.problem.noAddress",
  no_lines: "invoices.problem.noLines",
  rate_limited: "invoices.limited",
  // Its price and who has the money are asked on the job, which pays the invoice too (B933).
  job_not_paid: "invoices.problem.jobNotPaid",
};
export const checkProblem = (code: string | null): string =>
  t(CHECK_PROBLEMS[code ?? ""] ?? "invoices.problem.failed");

/** The same for Mark paid once its check is gone: after a 500 or no answer it may be paid (B566). */
export const closedPayProblem = (code: string | null): string =>
  isNetworkFailure(code) || code === "internal_error"
    ? t("invoices.problem.maybePaid")
    : checkProblem(code);
