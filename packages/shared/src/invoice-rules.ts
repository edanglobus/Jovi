// What both apps know about a job's invoice (B563, moved down from the web's B336 and B562). The words
// stay in each app.
import type { Invoice, InvoiceStatus } from "./contract/invoices";
import type { JobDetail, PaymentMethod } from "./contract/jobs";
import { checkPricedForm, type PricedFormBody, pricedForm } from "./priced-form";

/** The job's invoice as read. `current`: the paid version, else the newest; null: none yet. */
export type HeldInvoice = { current: Invoice | null; others: Invoice[] };

export const versionsOf = (held: HeldInvoice | null | undefined): Invoice[] =>
  held?.current ? [held.current, ...held.others] : [];

/** Over 0 when `one` is newer than `other`: a new invoice after a canceled one starts again at version 1. */
const byAge = (one: Invoice, other: Invoice): number =>
  one.number - other.number || one.version - other.version;

/** An answer takes the place of the version it is about; a newer one becomes the current one. */
export function withAnswer(held: HeldInvoice, answer: Invoice): HeldInvoice {
  const { current } = held;
  const rest = versionsOf(held).filter((one) => one.id !== answer.id);
  if (!current || current.id === answer.id || byAge(answer, current) > 0) {
    return { current: answer, others: rest };
  }
  return { current, others: [...rest.filter((one) => one.id !== current.id), answer] };
}

/** What is left once a draft was deleted; the current one is picked as the API does. */
export function withoutVersion(held: HeldInvoice, id: string): HeldInvoice {
  const left = versionsOf(held).filter((one) => one.id !== id);
  const isPaid = (one: Invoice) => Number(one.status === "paid");
  const [current = null, ...others] = left.sort(
    (one, other) => isPaid(other) - isPaid(one) || byAge(other, one),
  );
  return { current, others };
}

/** The API answers a canceled invoice as `replaced`, for older apps: ask this first (B591). */
export const isInvoiceCanceled = ({ canceledAt }: Pick<Invoice, "canceledAt">): boolean =>
  Boolean(canceledAt);

/** What an invoice is called: its status, or canceled. */
export type InvoiceLook = InvoiceStatus | "canceled";
export const invoiceLook = (invoice: Pick<Invoice, "status" | "canceledAt">): InvoiceLook =>
  isInvoiceCanceled(invoice) ? "canceled" : invoice.status;

/** The version made after `invoice`, when it was read. */
export const newerOf = (held: HeldInvoice, invoice: Invoice): Invoice | null =>
  versionsOf(held).find((one) => one.previousVersionId === invoice.id) ?? null;

/** The version a draft fixes: it may be unpaid, or its email may have failed. */
export const fixedBy = (held: HeldInvoice, invoice: Invoice): Invoice | null =>
  (invoice.status === "draft" &&
    versionsOf(held).find((one) => one.id === invoice.previousVersionId)) ||
  null;

/** An erase takes the address it went to; a draft never had one, but its customer is read live. */
export const isInvoiceErased = ({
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

/**
 * What a version offers, in the order shown. Display only: the API decides. A canceled one is `replaced`
 * here. Cancel and delete are only on the web so far, so not in this table the phone draws from (B591).
 */
export function invoiceActions(
  invoice: Pick<Invoice, "status" | "wentOutPaid" | "sentTo" | "billTo">,
  { jobCanceled, canUndo, hasNewer, hasPaid }: Around,
): InvoiceAction[] {
  const { status, wentOutPaid } = invoice;
  if (status === "draft") {
    return jobCanceled || hasPaid || isInvoiceErased(invoice) ? [] : ["save", "send"];
  }
  // The PDF, an email and a new version all hold the customer's details.
  const withDetails = (): InvoiceAction[] => {
    if (isInvoiceErased(invoice)) return [];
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
export function holdsInvoiceBody(invoice: Invoice, body: PricedFormBody): boolean {
  const saved = checkPricedForm(pricedForm(invoice));
  return (
    invoice.status === "draft" && saved.ok && JSON.stringify(saved.body) === JSON.stringify(body)
  );
}

/** Its PDF says paid though it isn't; not said once nobody can open that PDF. */
export const pdfSaysPaid = (invoice: Invoice): boolean =>
  invoice.wentOutPaid && !isInvoiceErased(invoice);

/** Why this job can have no invoice; null when it can. Display only: the API decides. */
export function whyNoInvoice(
  job: Pick<JobDetail, "status" | "customer">,
  canSeeCustomer: boolean,
): "canceled" | "erased" | null {
  if (job.status === "canceled") return "canceled";
  // Without customer.view the job never says who it is for.
  return canSeeCustomer && job.customer === null ? "erased" : null;
}

const REFUSALS = {
  invoice_paid: "paid",
  invoice_canceled: "canceled",
  invoice_replaced: "replaced",
  invoice_not_paid: "notPaid",
  invoice_frozen: "frozen",
  invoice_changed: "changed",
  invoice_draft: "draft",
  not_newest: "notNewest",
  job_canceled: "jobCanceled",
  sent_as_paid: "sentAsPaid",
  permission_denied: "noAccess",
  no_business: "noAccess",
  not_found: "notFound",
} as const;

const CREATE_REFUSALS = {
  invoice_exists: "exists",
  job_canceled: "canceledNow",
  not_found: "gone",
  permission_denied: "noAccess",
  no_business: "noAccess",
  total_too_large: "totalTooHigh",
  passed_job: "passedJob",
} as const;

const nameIn =
  <Names extends Record<string, string>>(names: Names) =>
  (code: string | null): Names[keyof Names] | null =>
    code !== null && Object.hasOwn(names, code) ? (names[code] as Names[keyof Names]) : null;

/** The short name of a refusal after which the invoice is read again; null: any other failure. */
export const invoiceRefusal = nameIn(REFUSALS);
/** Why no invoice was made; null when trying again may work. */
export const createInvoiceRefusal = nameIn(CREATE_REFUSALS);
