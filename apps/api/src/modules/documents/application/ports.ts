// What the documents use cases need from outside. The adapters in ../adapters implement it.
import type { Cents, EstimateLineInput, Invoice, PaymentMethod, Result } from "@jovi/shared";
import type { InvoiceEmail } from "../../messaging";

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
  "job_not_paid",
  "invoice_canceled",
  "invoice_changed",
  "invoice_draft",
  "invoice_replaced",
  "invoice_not_paid",
  "sent_as_paid",
  "not_newest",
  "total_too_large",
  "no_lines",
  "no_customer_email",
  "no_business_address",
  "idempotency_key_reused",
  "pdf_not_ready",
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

/** The draft an edit or a send is for. */
interface SeenInvoice extends OneInvoice {
  /** Its updatedAt as the person saw it; left out, a change by someone else is not noticed. */
  updatedAt?: string | undefined;
}

/** Invoices (B335). Every call runs as the caller; the database checks job.close and the own-job
 * rule live. */
export interface InvoicesRepo {
  create(
    userId: string,
    input: { businessId: string; jobId: string } & InvoiceChanges,
    once: OnceRequest,
  ): InvoiceResult;
  /** The job's paid version, else the newest of its highest number; a canceled one until a new one is made. */
  forJob(userId: string, input: { businessId: string; jobId: string }): InvoiceResult;
  byId(userId: string, input: OneInvoice): InvoiceResult;
  edit(userId: string, input: SeenInvoice & InvoiceChanges): InvoiceResult;
  /** With a payment method it goes out paid. send and resend email the customer: they throw 429
   * over the limits of platform/document-email-limits.ts, and a repeat of a key counts nothing. */
  send(
    userId: string,
    input: SeenInvoice & { paymentMethod?: PaymentMethod | undefined },
    once: OnceRequest,
  ): InvoiceResult;
  revise(userId: string, input: OneInvoice, once: OnceRequest): InvoiceResult;
  /** Marks it paid by hand: no ledger row, no job change. */
  pay(
    userId: string,
    input: OneInvoice & { paymentMethod: PaymentMethod },
    once: OnceRequest,
  ): InvoiceResult;
  /** Makes a paid invoice unpaid (sent) again (B421). Also needs job.change_amount_after_close,
   * checked live by the database. */
  undoPaid(userId: string, input: OneInvoice, once: OnceRequest): InvoiceResult;
  /** Deletes a draft (answers null), or cancels a sent, unpaid invoice (B591). updatedAt as the person saw
   * it. Also needs job.change_amount_after_close, checked live by the database. */
  cancel(
    userId: string,
    input: OneInvoice & { updatedAt: string },
    once: OnceRequest,
  ): Promise<Result<Invoice | null, InvoiceRefusal>>;
  /** Queues one more email of a sent or paid invoice (B410). */
  resend(userId: string, input: OneInvoice, once: OnceRequest): InvoiceResult;
  /** Where the saved PDF is, older versions too, and the invoice's number for its name. */
  pdf(
    userId: string,
    input: OneInvoice,
  ): Promise<Result<InvoiceFile & { number: number }, InvoiceRefusal>>;
  /** For the queue handler, with no caller. emailId: which email this is; only the newest goes out. One held
   * back whose paid mark changed since is swapped for a new one here (B693). */
  toEmail(input: OneInvoice & { emailId: string }): Promise<InvoiceToEmailAnswer>;
  /** For the queue handler, with no caller: the newest email waits until then (B525). */
  holdEmail(input: OneInvoice & { emailId: string; until: Date }): Promise<void>;
  /** For the queue handlers, with no caller: how this email ended (B451). A failed newest email marks
   * the invoice and tells the owner once; one that went out clears the mark. */
  settleEmail(input: OneInvoice & { emailId: string; failed: boolean }): Promise<SettledEmail>;
}

/** What documents.settle_invoice_email answers. unchanged: already so, or not the newest email. */
export type SettledEmail =
  | { outcome: "failed"; notifications: number }
  | { outcome: "cleared" }
  | { outcome: "unchanged" };

/** Where an invoice's PDF lives in Storage. */
export interface InvoiceFile {
  bucket: string;
  path: string;
}

/** The frozen copy the PDF and the email are made from (documents.invoice_to_email). */
export interface InvoiceToEmail {
  number: number;
  /** A newer version was sent since: its PDF is kept as history, not emailed. */
  replaced: boolean;
  /** Canceled since: as replaced, which is then true too (B591). */
  canceled: boolean;
  /** Another email was asked for since: only that one goes out (B525). */
  newerEmail: boolean;
  /** `yyyy-mm-dd`, the send day in the business's time zone. */
  issuedOn: string;
  sentAt: string;
  sentTo: string;
  business: { name: string; phone: string | null; address: InvoiceEmail["business"]["address"] };
  customerName: string | null;
  jobAddress: string | null;
  lines: { text: string; quantity: number; unitCents: Cents; totalCents: Cents }[];
  subtotalCents: Cents;
  taxBasisPoints: number;
  taxCents: Cents;
  totalCents: Cents;
  note: string | null;
  /** Set only when it went out paid; marking it paid later does not change it. */
  paidWith: PaymentMethod | null;
}
export type InvoiceToEmailAnswer =
  | { outcome: "ready"; invoice: InvoiceToEmail }
  | { outcome: "skipped"; reason: "not_found" | "erased" };

/** Same shape as the pdf integration's PdfDocument (application may not import integrations). */
export interface InvoiceDocument {
  business: { name: string; address: string[]; phone: string | null };
  number: string;
  date: string;
  billTo: string[];
  lines: { text: string; quantity: string; unit: string; total: string }[];
  sums: { label: string; value: string }[];
  note: string | null;
  status: string;
  questions: string | null;
  madeAt: string;
}
export const PDF_TOO_BIG = "pdf_too_big";
export interface PdfPort {
  /** Throws an error with the reason PDF_TOO_BIG when the file is over 1 MB: always, for this document.
   * missing: characters printed as "?" because the font has no letter for them. */
  write(
    document: InvoiceDocument,
    logo: Uint8Array | null,
  ): Promise<{
    bytes: Uint8Array;
    missing: number;
    /** Why the file has no logo although it got one. */
    logoLeftOut?: string;
    /** The class name of the error that drawing it threw. */
    logoError?: string;
  }>;
}

/** The logo an email was asked with, or why there is none (the files module's door, B454). */
export type ReadInvoiceLogo = (
  businessId: string,
  logoId: string,
  signal: AbortSignal,
) => Promise<Result<Uint8Array, string>>;

/** Saves a PDF with the secret key; only the queue handler gets it (ADR 0015). Throws. */
export interface InvoiceFileWriter {
  save(file: InvoiceFile, bytes: Uint8Array, signal: AbortSignal): Promise<void>;
}

export interface SignedLink {
  url: string;
  expiresAt: string;
}
/** Why Storage did not sign: step and status only, never a url or token, so it is safe to log. */
export interface SignFailure {
  reason: "refused" | "unavailable";
  step: string;
  status: number | undefined;
}
/** Signs a read link with the caller's own token (Storage RLS: documents.may_read_invoice). */
export interface InvoiceLinkSigner {
  read(
    file: InvoiceFile & { downloadName: string },
    accessToken: string,
    seconds: number,
  ): Promise<{ ok: true; link: SignedLink } | { ok: false; failure: SignFailure }>;
}
