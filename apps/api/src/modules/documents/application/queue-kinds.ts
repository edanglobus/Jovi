// Documents' queue kinds, with no requester. email_invoice (B410): build, save and email one sent
// invoice, queued by documents.send_invoice and resend_invoice. invoice_email_failed (B451): such an
// email was parked, planned by a trigger on platform.queue.
import { paymentMethods } from "@jovi/shared";
import { z } from "zod";
import { defineQueueKind } from "../../../platform/queue";

const emailInvoicePayload = z
  .object({
    invoiceId: z.uuid(),
    emailId: z.uuid(),
    paid: z.boolean(),
    // As it was when the email was asked for, so a retry has the same body under the same key.
    logoId: z.uuid().nullable(),
    // When and how it was paid, frozen for the same reason (B452). Not there when it is unpaid, or
    // when an API version before B452 asked for the email.
    paidMark: z
      .object({ on: z.iso.date(), with: z.enum(paymentMethods) })
      .strict()
      .optional(),
  })
  .strict();
export type EmailInvoicePayload = z.infer<typeof emailInvoicePayload>;

export const emailInvoiceKind = defineQueueKind("documents.email_invoice", {
  schema: emailInvoicePayload,
});

const invoiceEmailFailedPayload = emailInvoicePayload.pick({ invoiceId: true, emailId: true });
export type InvoiceEmailFailedPayload = z.infer<typeof invoiceEmailFailedPayload>;

export const invoiceEmailFailedKind = defineQueueKind("documents.invoice_email_failed", {
  schema: invoiceEmailFailedPayload,
});
