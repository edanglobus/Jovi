// The invoice's API calls through the web's typed client. A failure throws its error code; a read
// the API refuses answers null, so what was held stops showing at once.
import {
  codeOf,
  createInvoice,
  editInvoice,
  getInvoice,
  getInvoicePdf,
  getJobDetail,
  getJobInvoice,
  getJobMoney,
  type Invoice,
  isGoneCode,
  type JobDetail,
  type PaymentMethod,
  type PricedFormBody,
  payInvoice,
  resendInvoice,
  reviseInvoice,
  sendInvoice,
  undoInvoicePaid,
  valueOrThrow,
} from "@jovi/shared";
import type { QueryFunctionContext } from "@tanstack/react-query";
import { getApi } from "../../api";
import { type HeldInvoice, type SendWay, versionsOf } from "./invoices";

const isMissing = (code: string | null): boolean => code === "not_found";

/** The answer of `read`, or `instead` when it fails with a code that `isExpected`. */
async function unless<T, I>(
  isExpected: (code: string | null) => boolean,
  read: Promise<T>,
  instead: I,
): Promise<T | I> {
  try {
    return await read;
  } catch (error) {
    if (isExpected(codeOf(error))) return instead;
    throw error;
  }
}

const readJob = async (businessId: string, jobId: string): Promise<JobDetail> =>
  valueOrThrow(await getApi().call(getJobDetail, { params: { jobId }, query: { businessId } })).job;

const readCurrent = async (businessId: string, jobId: string): Promise<Invoice> =>
  valueOrThrow(await getApi().call(getJobInvoice, { params: { jobId }, query: { businessId } }))
    .invoice;

export const readVersion = async (businessId: string, invoiceId: string): Promise<Invoice> =>
  valueOrThrow(await getApi().call(getInvoice, { params: { invoiceId }, query: { businessId } }))
    .invoice;

/** The job's invoice now, with the version a draft fixes and every version of `known`. */
async function readInvoice(
  businessId: string,
  jobId: string,
  known: Invoice[],
): Promise<HeldInvoice> {
  const current = await unless(isMissing, readCurrent(businessId, jobId), null);
  if (!current) return { current: null, others: [] };
  const ids = new Set(known.map((one) => one.id));
  // A draft can't say that the version before it is unpaid or that its email failed (B451).
  if (current.status === "draft" && current.previousVersionId) ids.add(current.previousVersionId);
  ids.delete(current.id);
  const others = await Promise.all(
    [...ids].map((id) => unless(isMissing, readVersion(businessId, id), null)),
  );
  return { current, others: others.filter((one) => one !== null) };
}

// Contact and note leave memory with the page or drawer.
const NOT_KEPT = { staleTime: 0, gcTime: 0 } as const;

/** null: the job is gone or not theirs. */
export const jobQuery = (businessId: string, jobId: string) => ({
  queryKey: ["jobs", "invoice-job", businessId, jobId] as const,
  queryFn: () => unless(isGoneCode, readJob(businessId, jobId), null),
  ...NOT_KEPT,
});

/** The page and the drawer's card read the same one; null: refused. */
export const invoiceQuery = (businessId: string, jobId: string) => ({
  queryKey: ["jobs", "invoice", businessId, jobId] as const,
  queryFn: ({ client, queryKey }: Pick<QueryFunctionContext, "client" | "queryKey">) => {
    const held = client.getQueryData<HeldInvoice | null>(queryKey);
    return unless(isGoneCode, readInvoice(businessId, jobId, versionsOf(held)), null);
  },
  ...NOT_KEPT,
});

const readPaidWith = async (businessId: string, jobId: string): Promise<PaymentMethod> =>
  valueOrThrow(await getApi().call(getJobMoney, { params: { jobId }, query: { businessId } })).money
    .paymentMethod;

/** How the customer paid at the close: only a done job has it. */
export const paidWithQuery = (businessId: string, jobId: string) => ({
  queryKey: ["jobs", "invoice-paid-with", businessId, jobId] as const,
  queryFn: () => readPaidWith(businessId, jobId),
  ...NOT_KEPT,
});

/** A short-lived signed link to the PDF as it was sent. Open it and drop it: never keep or log it. */
export const readPdfLink = async (businessId: string, invoiceId: string): Promise<string> =>
  valueOrThrow(await getApi().call(getInvoicePdf, { params: { invoiceId }, query: { businessId } }))
    .url;

/** Starts the job's invoice; the API picks its lines and tax. */
export const createDraft = async ({
  businessId,
  jobId,
  idempotencyKey,
}: {
  businessId: string;
  jobId: string;
  idempotencyKey: string;
}): Promise<Invoice> =>
  valueOrThrow(
    await getApi().call(createInvoice, {
      params: { jobId },
      body: { businessId },
      idempotencyKey,
    }),
  ).invoice;

/** The draft a write is about, as the person saw it: a newer one is refused (B570). */
type Seen = Pick<Invoice, "id" | "updatedAt">;

export const editDraft = async (
  businessId: string,
  { id, updatedAt }: Seen,
  body: PricedFormBody,
): Promise<Invoice> =>
  valueOrThrow(
    await getApi().call(editInvoice, {
      params: { invoiceId: id },
      body: { businessId, ...body, updatedAt },
    }),
  ).invoice;

type Write = { businessId: string; invoiceId: string; idempotencyKey: string };

const partsOf = ({ businessId, invoiceId, idempotencyKey }: Write) => ({
  params: { invoiceId },
  body: { businessId },
  idempotencyKey,
});

export const resend = async (write: Write): Promise<Invoice> =>
  valueOrThrow(await getApi().call(resendInvoice, partsOf(write))).invoice;

export const undoPaid = async (write: Write): Promise<Invoice> =>
  valueOrThrow(await getApi().call(undoInvoicePaid, partsOf(write))).invoice;

export const newVersion = async (write: Write): Promise<Invoice> =>
  valueOrThrow(await getApi().call(reviseInvoice, partsOf(write))).invoice;

/** The body with how the customer paid, when they did. */
const paidParts = (write: Write, paymentMethod: PaymentMethod) => {
  const { body, ...rest } = partsOf(write);
  return { ...rest, body: { ...body, paymentMethod } };
};

/** Sends the draft last saved at `updatedAt`: marked paid with a method, else unpaid. */
export const sendDraft = async (
  write: Write,
  { updatedAt }: Seen,
  way: SendWay,
): Promise<Invoice> => {
  const { body, ...rest } = way === "not_paid" ? partsOf(write) : paidParts(write, way);
  return valueOrThrow(await getApi().call(sendInvoice, { ...rest, body: { ...body, updatedAt } }))
    .invoice;
};

export const markPaid = async (write: Write, paymentMethod: PaymentMethod): Promise<Invoice> =>
  valueOrThrow(await getApi().call(payInvoice, paidParts(write, paymentMethod))).invoice;
