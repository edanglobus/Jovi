// The invoice's API calls, and the save that never writes over someone else (B563, moved down from the
// web's B336 and B562). A failure throws its error code.
import { codeOf, isGoneCode, valueOrThrow } from "./contract/api-failure";
import type { ApiClient, ApiResult, CallInput } from "./contract/client";
import {
  cancelInvoice,
  createInvoice,
  editInvoice,
  getInvoice,
  getInvoicePdf,
  getJobInvoice,
  type Invoice,
  payInvoice,
  resendInvoice,
  reviseInvoice,
  sendInvoice,
  undoInvoicePaid,
} from "./contract/invoices";
import { getJobMoney, type PaymentMethod } from "./contract/jobs";
import { type HeldInvoice, holdsInvoiceBody, type SendWay } from "./invoice-rules";
import type { PricedFormBody } from "./priced-form";

/** The draft a write is about, as the person saw it: a newer one is refused (B570). */
export type SeenInvoice = Pick<Invoice, "id" | "updatedAt">;

const invoiceIn = (answer: ApiResult<{ invoice: Invoice }>) => valueOrThrow(answer).invoice;

type KeyedRoute =
  | typeof sendInvoice
  | typeof reviseInvoice
  | typeof payInvoice
  | typeof undoInvoicePaid
  | typeof resendInvoice;

// Plain `then`, as in estimate-writes.ts: an async function costs far more in the phone's bundle.
export function invoiceCalls(api: Pick<ApiClient, "call">, businessId: string) {
  const query = { businessId };
  /** A write on one version that must land once. */
  const once = <Route extends KeyedRoute>(
    route: Route,
    invoiceId: string,
    body: Omit<CallInput<Route>["body"], "businessId">,
    idempotencyKey: string,
  ): Promise<Invoice> => {
    const input = { params: { invoiceId }, body: { businessId, ...body }, idempotencyKey };
    return api.call(route as typeof sendInvoice, input).then(invoiceIn);
  };

  const readVersion = (invoiceId: string): Promise<Invoice> =>
    api.call(getInvoice, { params: { invoiceId }, query }).then(invoiceIn);

  /** null: that version is gone. */
  const readIfThere = (id: string): Promise<Invoice | null> =>
    readVersion(id).catch((error: unknown) => {
      if (codeOf(error) === "not_found") return null;
      throw error;
    });

  /** With the version a draft fixes, and every version of `known`. */
  function withOthers(current: Invoice, known: readonly Invoice[]): Promise<HeldInvoice> {
    const ids = new Set(known.map((one) => one.id));
    // A draft can't say that the version before it is unpaid or that its email failed (B451).
    if (current.status === "draft" && current.previousVersionId) ids.add(current.previousVersionId);
    ids.delete(current.id);
    return Promise.all([...ids].map(readIfThere)).then((others) => ({
      current,
      others: others.filter((one) => one !== null),
    }));
  }

  return {
    readVersion,

    /**
     * The job's invoice now. Null when the API refuses the read: an answer, so what was held stops
     * showing at once.
     */
    readInvoice: (jobId: string, known: readonly Invoice[]): Promise<HeldInvoice | null> =>
      api
        .call(getJobInvoice, { params: { jobId }, query })
        .then((answer): HeldInvoice | Promise<HeldInvoice> => {
          if (!answer.ok && answer.error.code === "not_found") return { current: null, others: [] };
          return withOthers(invoiceIn(answer), known);
        })
        .catch((error: unknown) => {
          if (isGoneCode(codeOf(error))) return null;
          throw error;
        }),

    /** How the customer paid at the close: only a done job has it. */
    readPaidWith: (jobId: string): Promise<PaymentMethod> =>
      api
        .call(getJobMoney, { params: { jobId }, query })
        .then((answer) => valueOrThrow(answer).money.paymentMethod),

    /** A short-lived signed link to the PDF as it was sent. Open it and drop it: never keep or log it. */
    readPdfLink: (invoiceId: string): Promise<string> =>
      api
        .call(getInvoicePdf, { params: { invoiceId }, query })
        .then((answer) => valueOrThrow(answer).url),

    /** Starts the job's invoice; the API picks its lines and tax. */
    createDraft: (jobId: string, idempotencyKey: string) =>
      api
        .call(createInvoice, { params: { jobId }, body: { businessId }, idempotencyKey })
        .then(invoiceIn),

    editDraft: ({ id, updatedAt }: SeenInvoice, body: PricedFormBody) =>
      api
        .call(editInvoice, { params: { invoiceId: id }, body: { businessId, ...body, updatedAt } })
        .then(invoiceIn),

    /** Marked paid with a method, else unpaid. */
    sendDraft: ({ id, updatedAt }: SeenInvoice, way: SendWay, key: string) =>
      once(sendInvoice, id, { ...(way !== "not_paid" && { paymentMethod: way }), updatedAt }, key),

    resend: (id: string, key: string) => once(resendInvoice, id, {}, key),
    newVersion: (id: string, key: string) => once(reviseInvoice, id, {}, key),
    markPaid: (id: string, paymentMethod: PaymentMethod, key: string) =>
      once(payInvoice, id, { paymentMethod }, key),
    undoPaid: (id: string, key: string) => once(undoInvoicePaid, id, {}, key),

    /** Cancels an unpaid invoice as the person saw it; null: it was a draft, now deleted (B591). */
    cancel: ({ id, updatedAt }: SeenInvoice, idempotencyKey: string): Promise<Invoice | null> =>
      api
        .call(cancelInvoice, {
          params: { invoiceId: id },
          body: { businessId, updatedAt },
          idempotencyKey,
        })
        .then((answer) => valueOrThrow(answer).invoice),
  };
}
export type InvoiceCalls = ReturnType<typeof invoiceCalls>;

/**
 * Saves over the draft the typed text started from; "conflict" when someone else saved it since.
 * `asRead`: that draft as the page read it last.
 */
export async function saveInvoiceOver(
  { edit, read }: { edit: InvoiceCalls["editDraft"]; read: InvoiceCalls["readVersion"] },
  base: Invoice,
  body: PricedFormBody,
  asRead: Invoice | null,
): Promise<Invoice | "conflict"> {
  // The change may be this same save from before: it landed and only its answer got lost.
  const sameOrConflict = (now: Invoice) => (holdsInvoiceBody(now, body) ? now : "conflict");
  if (asRead && asRead.updatedAt !== base.updatedAt) return sameOrConflict(asRead);
  try {
    return await edit(base, body);
  } catch (error) {
    if (codeOf(error) !== "invoice_changed") throw error;
    return sameOrConflict(await read(base.id));
  }
}
