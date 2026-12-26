// The invoice's calls (`invoiceCalls` in @jovi/shared) through the web's typed client, and its queries. A
// failure throws its error code; a read the API refuses answers null, so what was held stops showing at once.
import {
  codeOf,
  getJobDetail,
  type HeldInvoice,
  type Invoice,
  invoiceCalls,
  isGoneCode,
  type JobDetail,
  type PaymentMethod,
  type PricedFormBody,
  type SeenInvoice,
  type SendWay,
  saveInvoiceOver,
  valueOrThrow,
  versionsOf,
} from "@jovi/shared";
import type { QueryFunctionContext } from "@tanstack/react-query";
import { getApi } from "../../api";

const readJob = async (businessId: string, jobId: string): Promise<JobDetail | null> => {
  try {
    const input = { params: { jobId }, query: { businessId } };
    return valueOrThrow(await getApi().call(getJobDetail, input)).job;
  } catch (error) {
    if (isGoneCode(codeOf(error))) return null;
    throw error;
  }
};

const callsOf = (businessId: string) => invoiceCalls(getApi(), businessId);

export const readVersion = (businessId: string, invoiceId: string): Promise<Invoice> =>
  callsOf(businessId).readVersion(invoiceId);

// Contact and note leave memory with the page or drawer.
const NOT_KEPT = { staleTime: 0, gcTime: 0 } as const;

/** null: the job is gone or not theirs. */
export const jobQuery = (businessId: string, jobId: string) => ({
  queryKey: ["jobs", "invoice-job", businessId, jobId] as const,
  queryFn: () => readJob(businessId, jobId),
  ...NOT_KEPT,
});

/** The page and the drawer's card read the same one; null: refused. */
export const invoiceQuery = (businessId: string, jobId: string) => ({
  queryKey: ["jobs", "invoice", businessId, jobId] as const,
  queryFn: ({ client, queryKey }: Pick<QueryFunctionContext, "client" | "queryKey">) => {
    const held = client.getQueryData<HeldInvoice | null>(queryKey);
    return callsOf(businessId).readInvoice(jobId, versionsOf(held));
  },
  ...NOT_KEPT,
});

/** How the customer paid at the close: only a done job has it. */
export const paidWithQuery = (businessId: string, jobId: string) => ({
  queryKey: ["jobs", "invoice-paid-with", businessId, jobId] as const,
  queryFn: () => callsOf(businessId).readPaidWith(jobId),
  ...NOT_KEPT,
});

/** A short-lived signed link to the PDF as it was sent. Open it and drop it: never keep or log it. */
export const readPdfLink = (businessId: string, invoiceId: string): Promise<string> =>
  callsOf(businessId).readPdfLink(invoiceId);

/** Starts the job's invoice; the API picks its lines and tax. */
export const createDraft = (ids: {
  businessId: string;
  jobId: string;
  idempotencyKey: string;
}): Promise<Invoice> => callsOf(ids.businessId).createDraft(ids.jobId, ids.idempotencyKey);

/** Saves over the draft the typed text started from; "conflict" when someone else saved it since. */
export function saveOver(
  businessId: string,
  base: Invoice,
  body: PricedFormBody,
  asRead: Invoice | null,
): Promise<Invoice | "conflict"> {
  const { editDraft, readVersion: read } = callsOf(businessId);
  return saveInvoiceOver({ edit: editDraft, read }, base, body, asRead);
}

type Write = { businessId: string; invoiceId: string; idempotencyKey: string };

export const resend = ({ businessId, invoiceId, idempotencyKey }: Write): Promise<Invoice> =>
  callsOf(businessId).resend(invoiceId, idempotencyKey);

export const undoPaid = ({ businessId, invoiceId, idempotencyKey }: Write): Promise<Invoice> =>
  callsOf(businessId).undoPaid(invoiceId, idempotencyKey);

/** Cancels an unpaid invoice as it was seen; null: it was a draft, now deleted (B591). */
export const cancel = (
  { businessId, idempotencyKey }: Pick<Write, "businessId" | "idempotencyKey">,
  seen: SeenInvoice,
): Promise<Invoice | null> => callsOf(businessId).cancel(seen, idempotencyKey);

export const newVersion = ({ businessId, invoiceId, idempotencyKey }: Write): Promise<Invoice> =>
  callsOf(businessId).newVersion(invoiceId, idempotencyKey);

/** Sends the draft as it was seen: marked paid with a method, else unpaid. */
export const sendDraft = (
  { businessId, idempotencyKey }: Write,
  seen: SeenInvoice,
  way: SendWay,
): Promise<Invoice> => callsOf(businessId).sendDraft(seen, way, idempotencyKey);

export const markPaid = (
  { businessId, invoiceId, idempotencyKey }: Write,
  paymentMethod: PaymentMethod,
): Promise<Invoice> => callsOf(businessId).markPaid(invoiceId, paymentMethod, idempotencyKey);
