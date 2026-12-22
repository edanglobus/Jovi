// What the documents use cases need from outside. The adapters in ../adapters implement it.
import type { EstimateLineInput, Invoice, PaymentMethod, Result } from "@jovi/shared";

/** What an invoice write sends to the database: only the keys the person sent. */
export interface InvoiceChanges {
  lines?: EstimateLineInput[] | undefined;
  taxBasisPoints?: number | undefined;
  /** Empty clears it. */
  note?: string | undefined;
}

/** Why a call was refused. Each route's contract lists the ones it can answer. */
export const invoiceRefusals = [
  "not_found",
  "job_canceled",
  "invoice_exists",
  "invoice_frozen",
  "invoice_paid",
  "invoice_draft",
  "invoice_replaced",
  "not_newest",
  "total_too_large",
  "no_lines",
  "no_customer_email",
  "no_business_address",
  "idempotency_key_reused",
] as const;
export type InvoiceRefusal = (typeof invoiceRefusals)[number];

export type InvoiceResult = Promise<Result<Invoice, InvoiceRefusal>>;

export interface OnceRequest {
  key: string;
  requestHash: string;
}

interface OneInvoice {
  businessId: string;
  invoiceId: string;
}

/** Invoices (B335). Every call runs as the caller; the database checks job.close and the own-job
 * rule live. */
export interface InvoicesRepo {
  create(
    userId: string,
    input: { businessId: string; jobId: string } & InvoiceChanges,
    once: OnceRequest,
  ): InvoiceResult;
  /** The job's paid version, else its newest. */
  forJob(userId: string, input: { businessId: string; jobId: string }): InvoiceResult;
  byId(userId: string, input: OneInvoice): InvoiceResult;
  edit(userId: string, input: OneInvoice & InvoiceChanges): InvoiceResult;
  /** With a payment method it goes out paid. */
  send(
    userId: string,
    input: OneInvoice & { paymentMethod?: PaymentMethod | undefined },
    once: OnceRequest,
  ): InvoiceResult;
  revise(userId: string, input: OneInvoice, once: OnceRequest): InvoiceResult;
  /** Marks it paid by hand: no ledger row, no job change. */
  pay(
    userId: string,
    input: OneInvoice & { paymentMethod: PaymentMethod },
    once: OnceRequest,
  ): InvoiceResult;
}
