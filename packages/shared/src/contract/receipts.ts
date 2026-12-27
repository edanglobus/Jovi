// The receipt of a done job (F6): it goes to the customer only when the owner sends it (B717).
// Spec: agent-os/specs/2026-12-26-0845-owner-sends-receipt
import { z } from "zod";
import { customerEmailSchema } from "./customers";
import { passedJobRefusal } from "./passed-job-refusal";
import { defineRoute } from "./route";

/** Where a done job's receipt stands. A wait and a failure are on the job (`receiptWaitsUntil`, `receiptFailedAt`). */
export const receiptSchema = z.object({
  to: z.string().nullable().describe("The customer's saved email; null: none saved"),
  invoiced: z
    .boolean()
    .describe(
      "An invoice was emailed for this job, so no receipt can be sent: sendReceipt refuses",
    ),
  askedAt: z.iso.datetime().nullable().describe("When the owner sent it last; null: never"),
  sentAt: z.iso
    .datetime()
    .nullable()
    .describe("When it went out; null while it is on its way, waits, failed or was never sent"),
});
export type Receipt = z.infer<typeof receiptSchema>;

export const sendReceipt = defineRoute({
  id: "sendReceipt",
  method: "post",
  path: "/v1/jobs/{jobId}/send-receipt",
  tag: "messaging",
  summary:
    "Email the customer the receipt of a done job; a close never does it by itself. Again after it went out or failed is a new email; while one is on its way or waits for the next day nothing more is sent",
  // The owner's right on a done job, as undoInvoicePaid: a tech never sends a receipt.
  access: "job.change_amount_after_close",
  idempotent: true,
  params: z.object({ jobId: z.uuid() }),
  body: z.object({
    businessId: z.uuid(),
    customerEmail: customerEmailSchema
      .optional()
      .describe("Saved on the job's customer first, in place of a saved one. Leave out to keep it"),
  }),
  response: { status: 200, schema: z.object({ receipt: receiptSchema }) },
  errors: [
    { status: 404, code: "not_found", when: "The caller is not in the business, or no such job" },
    { status: 409, code: "illegal_status_change", when: "Only a done job has a receipt" },
    {
      status: 409,
      code: "job_invoiced",
      when: "An invoice was emailed for this job: it is the job's document",
    },
    { status: 422, code: "no_customer_email", when: "The job's customer has no email" },
    {
      status: 422,
      code: "no_business_address",
      when: "The business has no postal address, which every customer email must show",
    },
    {
      status: 429,
      code: "rate_limited",
      when: "Too many receipt emails in an hour: for this job, to this address or by this caller. Nothing was sent. Retry-After says when to try again; a repeat of an Idempotency-Key does not count",
    },
    passedJobRefusal,
  ],
});

export const receiptRoutes = [sendReceipt] as const;
