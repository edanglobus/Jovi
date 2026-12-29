// Invoices (light F16, B335): the bill for a job, with priced lines and a number per business. A
// sent copy is frozen; a fix is a new version with the same number. Paid is marked by hand: no
// card is charged and the ledger never changes here. A sent invoice is
// emailed to the customer as a PDF.
// Specs: agent-os/specs/2026-12-22-1802-invoice-api, 2026-12-22-2107-invoice-pdf-email,
// 2026-12-23-0002-undo-invoice-paid, 2026-12-23-0321-invoice-email-failed,
// 2026-12-23-1721-invoice-went-out-paid, 2026-12-26-1400-cancel-invoice
import { z } from "zod";
import {
  customerNote,
  estimateLineSchema,
  pricedLinesInput,
  seenUpdatedAt,
  taxBasisPoints,
} from "./estimates";
import { businessAddressSchema } from "./identity";
import { paymentMethods } from "./jobs";
import { passedJobRefusal } from "./passed-job-refusal";
import { defineRoute } from "./route";

/**
 * What the invoice is now. `sent` is shown as Unpaid; `replaced`: its next version was sent, or, with
 * `canceledAt`, it was canceled (older apps fail on a status they don't know).
 */
export const invoiceStatuses = ["draft", "sent", "paid", "replaced"] as const;
export type InvoiceStatus = (typeof invoiceStatuses)[number];

export const invoiceSchema = z.object({
  id: z.uuid(),
  businessId: z.uuid(),
  jobId: z.uuid(),
  number: z.int().describe("Per business from 1001; the same on every version"),
  version: z.int().min(1),
  previousVersionId: z.uuid().nullable(),
  status: z
    .enum(invoiceStatuses)
    .describe("replaced with canceledAt set: the invoice was canceled. Read canceledAt first"),
  canceledAt: z.iso
    .datetime()
    .nullable()
    .optional()
    .describe(
      "When the owner canceled it, else null. The API always sends it; missing (an older API) counts as null (B591)",
    ),
  canceledInvoices: z
    .array(z.object({ id: z.uuid(), number: z.int() }))
    .optional()
    .describe(
      "This job's other canceled invoices, highest number first: the last version of each. The API always sends it; missing counts as none (B591)",
    ),
  estimateNumber: z
    .int()
    .nullable()
    .describe("The approved estimate its lines were copied from (E-<number>), or null"),
  from: z
    .object({
      name: z.string(),
      phone: z.string().nullable(),
      address: businessAddressSchema.nullable(),
    })
    .describe("The business: live on a draft, as it was at the send after"),
  billTo: z
    .object({ name: z.string().nullable(), address: z.string().nullable() })
    .nullable()
    .describe(
      "The customer: live on a draft, as it was at the send after. Null for a tech once their job is closed, and after an erase",
    ),
  sentTo: z
    .string()
    .nullable()
    .describe("The email address it was sent to; only for people who see every job"),
  lines: z.array(estimateLineSchema),
  subtotalCents: z.int(),
  taxBasisPoints: z.int(),
  taxCents: z.int().describe("subtotal x rate, rounded half up to a cent"),
  totalCents: z.int(),
  note: z.string().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  sentAt: z.iso.datetime().nullable(),
  emailFailedAt: z.iso
    .datetime()
    .nullable()
    .describe(
      "When its last email failed for good: the provider refused it, or every try failed. Null while it is being tried, once it goes out, after a resend (until that fails too), once replaced and after an erase. Always null to a technician who added the job: the owner sees it (B451)",
    ),
  emailWaitsUntil: z.iso
    .datetime()
    .nullable()
    .describe(
      "When today's email limit holds its last email back: it goes out by itself after this time, so offer no resend. Null when nothing waits, and once that time has passed. Always null to a technician who added the job (B525)",
    ),
  paidAt: z.iso
    .datetime()
    .nullable()
    .describe("When a person marked it paid; null again after undoInvoicePaid"),
  paymentMethod: z.enum(paymentMethods).nullable(),
  wentOutPaid: z
    .boolean()
    .describe(
      "True when this version went out marked paid, that was undone (undoInvoicePaid) and it is unpaid now: its PDF still says paid, so resendInvoice answers 409 sent_as_paid. Offer a new version (reviseInvoice), not a resend. False once it is marked paid again or replaced",
    ),
});
export type Invoice = z.infer<typeof invoiceSchema>;

const invoiceAnswer = z.object({ invoice: invoiceSchema });
const jobParams = z.object({ jobId: z.uuid() });
const invoiceParams = z.object({ invoiceId: z.uuid() });
const inBusiness = z.object({ businessId: z.uuid() });

const notFound = {
  status: 404,
  code: "not_found",
  when: "The caller is not in the business, or no such invoice or job they can price",
} as const;
/** For writes that may save text about the customer. */
const notFoundOrErased = {
  ...notFound,
  when: `${notFound.when}, or the job's customer was erased`,
} as const;
const jobCanceled = {
  status: 409,
  code: "job_canceled",
  when: "The job is canceled: there is nothing to bill",
} as const;
const frozen = {
  status: 409,
  code: "invoice_frozen",
  when: "The invoice is not a draft",
} as const;
/** For a write that would go over, or send, what another person saved meanwhile (B570). */
const draftUpdatedAt = seenUpdatedAt
  .optional()
  .describe(
    "The invoice's updatedAt as the person saw it, unchanged. The app always sends it; left out, a change by someone else is not noticed",
  );
const invoiceChanged = {
  status: 409,
  code: "invoice_changed",
  when: "The invoice changed after updatedAt: read it again",
} as const;
const alreadyPaid = {
  status: 409,
  code: "invoice_paid",
  when: "A version of this invoice is paid",
} as const;
const jobNotPaid = {
  status: 409,
  code: "job_not_paid",
  when: "Its job was closed as not paid: markJobPaid marks both paid",
} as const;
const alreadyCanceled = {
  status: 409,
  code: "invoice_canceled",
  when: "The invoice was canceled: make a new one with createInvoice",
} as const;
const totalTooLarge = {
  status: 422,
  code: "total_too_large",
  when: "The total with tax is above the highest job price",
} as const;

/** sendInvoice and resendInvoice both email the customer, so they share the count. */
const tooManyEmails = {
  status: 429,
  code: "rate_limited",
  when: "Too many invoice emails in an hour, sends and resends together: for this job (all versions), to this address or by this caller. Nothing was sent. Retry-After says when to try again; a repeat of an Idempotency-Key does not count",
} as const;

// Spec: agent-os/specs/2026-12-22-1802-invoice-api
export const createInvoice = defineRoute({
  id: "createInvoice",
  method: "post",
  path: "/v1/jobs/{jobId}/invoices",
  tag: "documents",
  summary:
    "Start the job's invoice as a draft with its number. With no lines it copies the approved estimate (for a done job only when its total is the amount charged), else one line with the job's type and price. A job has one invoice; fix a sent one with reviseInvoice. After cancelInvoice a new one can be made, with its own number",
  // Who may close (price) the job may bill it: the owner any job, a tech their own.
  access: "job.close",
  idempotent: true,
  params: jobParams,
  body: inBusiness.extend({
    lines: pricedLinesInput
      .optional()
      .describe("Leave out to copy the approved estimate or the job's price or charged amount"),
    taxBasisPoints: taxBasisPoints
      .optional()
      .describe(
        "Tax rate in basis points: 825 is 8.25%. Default: the copied estimate's, else the job's, else (an open job) the business's saved one",
      ),
    note: customerNote.optional(),
  }),
  response: { status: 201, schema: invoiceAnswer },
  errors: [
    notFoundOrErased,
    jobCanceled,
    {
      status: 409,
      code: "invoice_exists",
      when: "The job already has an invoice that is not canceled",
    },
    totalTooLarge,
    passedJobRefusal,
  ],
});

// Spec: agent-os/specs/2026-12-22-1802-invoice-api
export const getJobInvoice = defineRoute({
  id: "getJobInvoice",
  method: "get",
  path: "/v1/jobs/{jobId}/invoice",
  tag: "documents",
  summary:
    "The job's invoice: its paid version when there is one, else the newest version of its highest number. A canceled one only while the job has no other",
  access: "job.close",
  params: jobParams,
  query: inBusiness,
  response: { status: 200, schema: invoiceAnswer },
  errors: [
    { ...notFound, when: "Not in the business, no such job they can price, or no invoice yet" },
  ],
});

// Spec: agent-os/specs/2026-12-22-1802-invoice-api
export const getInvoice = defineRoute({
  id: "getInvoice",
  method: "get",
  path: "/v1/invoices/{invoiceId}",
  tag: "documents",
  summary: "One version of an invoice, older ones too (previousVersionId walks back)",
  access: "job.close",
  params: invoiceParams,
  query: inBusiness,
  response: { status: 200, schema: invoiceAnswer },
  errors: [notFound],
});

// Spec: agent-os/specs/2026-12-22-1802-invoice-api
export const editInvoice = defineRoute({
  id: "editInvoice",
  method: "patch",
  path: "/v1/invoices/{invoiceId}",
  tag: "documents",
  summary: "Change a draft. Sent things are frozen. lines, when given, replace all lines",
  access: "job.close",
  params: invoiceParams,
  body: inBusiness.extend({
    lines: pricedLinesInput.optional(),
    taxBasisPoints: taxBasisPoints.optional(),
    note: customerNote.optional(),
    updatedAt: draftUpdatedAt,
  }),
  response: { status: 200, schema: invoiceAnswer },
  errors: [notFoundOrErased, jobCanceled, frozen, alreadyPaid, invoiceChanged, totalTooLarge],
});

// Spec: agent-os/specs/2026-12-22-1802-invoice-api
export const sendInvoice = defineRoute({
  id: "sendInvoice",
  method: "post",
  path: "/v1/invoices/{invoiceId}/send",
  tag: "documents",
  summary:
    "Freeze a draft and send it: keeps the business and customer details as they are now, the version it fixes becomes replaced, and an InvoiceSent event is saved. The PDF is then made and emailed to the customer in the background",
  access: "job.close",
  idempotent: true,
  params: invoiceParams,
  body: inBusiness.extend({
    paymentMethod: z
      .enum(paymentMethods)
      .optional()
      .describe("The customer paid already: it goes out marked paid. Leave out for unpaid"),
    updatedAt: draftUpdatedAt,
  }),
  response: { status: 200, schema: invoiceAnswer },
  errors: [
    notFoundOrErased,
    jobCanceled,
    frozen,
    alreadyPaid,
    jobNotPaid,
    { status: 422, code: "no_lines", when: "The invoice has no lines" },
    invoiceChanged,
    {
      status: 422,
      code: "no_customer_email",
      when: "The job's customer has no email to send the invoice to",
    },
    {
      status: 422,
      code: "no_business_address",
      when: "The business has no postal address, which every customer email must show",
    },
    tooManyEmails,
  ],
});

// Spec: agent-os/specs/2026-12-22-1802-invoice-api
export const reviseInvoice = defineRoute({
  id: "reviseInvoice",
  method: "post",
  path: "/v1/invoices/{invoiceId}/revise",
  tag: "documents",
  summary:
    "Fix a sent, unpaid invoice: a new draft version with the same number and a copy of its lines. The sent copy stays as it was until the new one is sent",
  access: "job.close",
  idempotent: true,
  params: invoiceParams,
  body: inBusiness,
  response: { status: 201, schema: invoiceAnswer },
  errors: [
    notFoundOrErased,
    jobCanceled,
    alreadyCanceled,
    { status: 409, code: "invoice_draft", when: "The invoice is a draft: edit it instead" },
    alreadyPaid,
    { status: 409, code: "not_newest", when: "A newer version exists: revise that one" },
  ],
});

// Spec: agent-os/specs/2026-12-22-1802-invoice-api
export const payInvoice = defineRoute({
  id: "payInvoice",
  method: "post",
  path: "/v1/invoices/{invoiceId}/pay",
  tag: "documents",
  summary:
    "Mark a sent invoice paid by hand, with how the customer paid. Charges nothing, and changes no split, balance or job amount",
  access: "job.close",
  idempotent: true,
  params: invoiceParams,
  body: inBusiness.extend({ paymentMethod: z.enum(paymentMethods) }),
  response: { status: 200, schema: invoiceAnswer },
  errors: [
    notFound,
    alreadyCanceled,
    { status: 409, code: "invoice_draft", when: "The invoice is a draft: send it first" },
    { status: 409, code: "invoice_replaced", when: "A newer version was sent: mark that one" },
    alreadyPaid,
    jobNotPaid,
  ],
});

// Spec: agent-os/specs/2026-12-23-0002-undo-invoice-paid
export const undoInvoicePaid = defineRoute({
  id: "undoInvoicePaid",
  method: "post",
  path: "/v1/invoices/{invoiceId}/undo-paid",
  tag: "documents",
  summary:
    "Undo a paid mark made by mistake: the invoice is sent (unpaid) again and can be revised or marked paid again. Saves who and when; the paid mark stays in the audit log. Emails nobody, and changes no split, balance or job amount",
  // The owner's right to fix money after the fact; a tech may mark paid but not undo it.
  access: "job.change_amount_after_close",
  idempotent: true,
  params: invoiceParams,
  body: inBusiness,
  response: { status: 200, schema: invoiceAnswer },
  errors: [
    notFound,
    {
      status: 409,
      code: "invoice_not_paid",
      when: "This version is not paid: a draft, unpaid, replaced, or undone already",
    },
  ],
});

// Spec: agent-os/specs/2026-12-26-1400-cancel-invoice
export const cancelInvoice = defineRoute({
  id: "cancelInvoice",
  method: "post",
  path: "/v1/invoices/{invoiceId}/cancel",
  tag: "documents",
  summary:
    "Delete a draft, or cancel a sent, unpaid invoice: it is owed no more and stays in the records with its number and PDF. A draft of a new version goes alone; the sent version still stands. Emails nobody, and changes no split, balance or job amount",
  // The owner's right to fix money after the fact, as undoInvoicePaid.
  access: "job.change_amount_after_close",
  idempotent: true,
  params: invoiceParams,
  body: inBusiness.extend({
    updatedAt: seenUpdatedAt.describe(
      "The invoice's updatedAt as the person saw it, unchanged: a draft sent meanwhile is never canceled by a press on Delete",
    ),
  }),
  response: {
    status: 200,
    schema: z.object({
      invoice: invoiceSchema
        .nullable()
        .describe("The canceled invoice; null: the draft is deleted"),
    }),
  },
  errors: [
    { ...notFound, when: `${notFound.when}, or the draft was deleted already` },
    alreadyCanceled,
    { status: 409, code: "invoice_paid", when: "This version is paid: undo the paid mark first" },
    { status: 409, code: "invoice_replaced", when: "A newer version was sent: cancel that one" },
    invoiceChanged,
    { status: 409, code: "not_newest", when: "A newer draft exists: delete or send it first" },
  ],
});

/** How long a link to an invoice's PDF works. Short: the file holds the customer's address. */
export const INVOICE_PDF_LINK_SECONDS = 60;

// Spec: agent-os/specs/2026-12-22-2107-invoice-pdf-email
export const resendInvoice = defineRoute({
  id: "resendInvoice",
  method: "post",
  path: "/v1/invoices/{invoiceId}/resend",
  tag: "documents",
  summary:
    "Email a sent or paid invoice again to the address it was sent to. No second email is queued while one waits for the next day (emailWaitsUntil), unless it was marked paid or that was undone since: then a new one takes its place. A paid one goes with a PDF that says when and how it was paid; getInvoicePdf still answers the PDF as it was sent. For another address make a new version",
  access: "job.close",
  idempotent: true,
  params: invoiceParams,
  body: inBusiness,
  response: { status: 200, schema: invoiceAnswer },
  errors: [
    notFoundOrErased,
    alreadyCanceled,
    { status: 409, code: "invoice_draft", when: "The invoice is a draft: send it first" },
    { status: 409, code: "invoice_replaced", when: "A newer version was sent: resend that one" },
    {
      status: 409,
      code: "sent_as_paid",
      when: "It went out marked paid and that was undone (undoInvoicePaid): its PDF still says paid. Make a new version",
    },
    tooManyEmails,
  ],
});

// Spec: agent-os/specs/2026-12-22-2107-invoice-pdf-email
export const getInvoicePdf = defineRoute({
  id: "getInvoicePdf",
  method: "get",
  path: "/v1/invoices/{invoiceId}/pdf",
  tag: "documents",
  summary:
    "A short-lived signed link to the PDF of a sent invoice, older versions too. A new link each call. A canceled one gives the PDF as it was sent",
  access: "job.close",
  params: invoiceParams,
  query: inBusiness,
  response: {
    status: 200,
    schema: z.object({
      url: z.url().describe("Signed read link; never saved or logged"),
      expiresAt: z.iso.datetime(),
    }),
  },
  errors: [
    {
      ...notFound,
      when: `${notFound.when}; the job's customer was erased; the caller is a tech and their job is closed; or Storage refused the link`,
    },
    { status: 409, code: "invoice_draft", when: "The invoice is a draft: it has no PDF" },
    {
      status: 409,
      code: "pdf_not_ready",
      when: "The PDF is not saved yet. Try again in a moment, or resend the invoice",
    },
    {
      status: 503,
      code: "storage_unavailable",
      when: "Storage could not be reached, or is not set up here. Nothing was signed; retry",
    },
  ],
});

export const invoiceRoutes = [
  createInvoice,
  getJobInvoice,
  getInvoice,
  editInvoice,
  sendInvoice,
  reviseInvoice,
  payInvoice,
  undoInvoicePaid,
  cancelInvoice,
  resendInvoice,
  getInvoicePdf,
] as const;
