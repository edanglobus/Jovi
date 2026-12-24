// What the invoice page and card say and show, without React (B336).
import {
  type BusinessAddress,
  checkPricedForm,
  DEFAULT_LOCALE,
  ESTIMATE_NUMBER_PREFIX,
  formatDate,
  formatTime,
  type Invoice,
  type InvoiceStatus,
  type JobDetail,
  type PaymentMethod,
  type PricedFormBody,
  pricedForm,
  taxPercentText,
} from "@jovi/shared";
import type { BadgeTone } from "@jovi/ui/web";
import { type TextKey, t } from "../../i18n";
import { centsText, isNetworkFailure } from "../ui";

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

export type InvoiceAction = "save" | "send" | "pdf" | "resend" | "revise" | "pay" | "undo";

/** What the page knows beside the version itself. */
type Around = {
  jobCanceled: boolean;
  canUndo: boolean;
  /** A newer version was made after it. */
  hasNewer: boolean;
  /** Another version is paid. */
  hasPaid: boolean;
};

/** What a version offers, in the order shown. Display only: the API decides. */
export function invoiceActions(
  invoice: Pick<Invoice, "status" | "wentOutPaid" | "sentTo" | "billTo">,
  { jobCanceled, canUndo, hasNewer, hasPaid }: Around,
): InvoiceAction[] {
  const { status, wentOutPaid } = invoice;
  if (status === "draft") {
    return jobCanceled || hasPaid || isErased(invoice) ? [] : ["save", "send"];
  }
  // The PDF, an email and a new version all hold the customer's details.
  const withDetails = (): InvoiceAction[] => {
    if (isErased(invoice)) return [];
    if (status === "replaced") return ["pdf"];
    const again: InvoiceAction[] = wentOutPaid ? ["pdf"] : ["pdf", "resend"];
    return status === "paid" || jobCanceled || hasNewer ? again : [...again, "revise"];
  };
  if (status === "sent") return [...withDetails(), "pay"];
  return status === "paid" && canUndo ? [...withDetails(), "undo"] : withDetails();
}

/**
 * The version the page shows and what it offers. `read` is it as last read; `typedOver` the draft that
 * unsaved text started from: the page keeps that one, unless it can't be saved any more.
 */
export function versionOnPage(
  held: HeldInvoice,
  read: Invoice,
  typedOver: Invoice | null,
  around: Pick<Around, "jobCanceled" | "canUndo">,
) {
  const versions = versionsOf(held);
  const offersOf = (invoice: Invoice) =>
    invoiceActions(invoice, {
      ...around,
      hasNewer: newerOf(held, invoice) !== null,
      hasPaid: versions.some((one) => one.id !== invoice.id && one.status === "paid"),
    });
  // An erase shows on the version as it is now.
  const billTo = versions.find((one) => one.id === typedOver?.id)?.billTo ?? null;
  const canSaveTyped = typedOver !== null && offersOf({ ...typedOver, billTo }).includes("save");
  const shown = canSaveTyped && typedOver.id === read.id ? typedOver : read;
  // One typed text at a time: another draft is only read until that text is saved or dropped.
  const isOtherDraft = shown.status === "draft" && typedOver !== null && typedOver.id !== shown.id;
  return {
    shown,
    newer: newerOf(held, shown),
    actions: isOtherDraft ? [] : offersOf(shown),
    /** The unsaved text can still be saved. */
    canSaveTyped,
  };
}

/** How a sent invoice goes out: unpaid, or as paid with a method (B335). */
export type SendWay = PaymentMethod | "not_paid";

/** The saved draft already holds what a save would send: that save landed, its answer got lost. */
export function holdsBody(invoice: Invoice, body: PricedFormBody): boolean {
  const saved = checkPricedForm(pricedForm(invoice));
  return (
    invoice.status === "draft" && saved.ok && JSON.stringify(saved.body) === JSON.stringify(body)
  );
}

/** Its PDF says paid though it isn't; not said once nobody can open that PDF. */
export const pdfSaysPaid = (invoice: Invoice): boolean => invoice.wentOutPaid && !isErased(invoice);

/** How an action went, in one line. */
export type LineNotice = { kind: "done" | "refused"; line: string };

/** What to say after Mark paid. A repeat answers the invoice as it is now: someone may have undone it. */
export const paidNotice = ({ status, number }: Invoice): LineNotice =>
  status === "paid"
    ? { kind: "done", line: t("invoices.markedPaid", { number }) }
    : { kind: "refused", line: t("invoices.refused.notPaid") };

export const invoiceHref = (jobId: string): string => `/jobs/${encodeURIComponent(jobId)}/invoice`;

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
  invoice_changed: "invoices.refused.changed",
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

/** Why this job can have no invoice; null when it can. Display only: the API decides. */
export function whyNoInvoice(
  job: Pick<JobDetail, "status" | "customer">,
  canSeeCustomer: boolean,
): TextKey | null {
  if (job.status === "canceled") return "invoices.create.canceled";
  // Without customer.view the job never says who it is for.
  return canSeeCustomer && job.customer === null ? "invoices.create.erased" : null;
}

/** Why no invoice was made; null when trying again may work. */
const CREATE_REFUSALS: Record<string, TextKey> = {
  invoice_exists: "invoices.create.exists",
  job_canceled: "invoices.create.canceledNow",
  not_found: "invoices.create.gone",
  permission_denied: "invoices.refused.noAccess",
  no_business: "invoices.refused.noAccess",
  total_too_large: "priced.totalTooHigh",
};
export const createRefusalText = (code: string | null): string | null => {
  const key = code === null ? undefined : CREATE_REFUSALS[code];
  return key ? t(key) : null;
};

/** Why an open check did not go through; it stays open, as nothing about the invoice changed. */
const CHECK_PROBLEMS: Record<string, TextKey> = {
  no_customer_email: "invoices.noEmail",
  no_business_address: "invoices.problem.noAddress",
  no_lines: "invoices.problem.noLines",
  rate_limited: "invoices.limited",
};
export const checkProblem = (code: string | null): string =>
  t(CHECK_PROBLEMS[code ?? ""] ?? "invoices.problem.failed");

/** The same for Mark paid once its check is gone: after a 500 or no answer it may be paid (B566). */
export const closedPayProblem = (code: string | null): string =>
  isNetworkFailure(code) || code === "internal_error"
    ? t("invoices.problem.maybePaid")
    : checkProblem(code);
