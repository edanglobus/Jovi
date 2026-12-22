// Documents' queue kind (B410): build, save and email one sent invoice. Queued by
// documents.send_invoice and resend_invoice, with no requester.
import { z } from "zod";
import { defineQueueKind } from "../../../platform/queue";

const emailInvoicePayload = z
  .object({ invoiceId: z.uuid(), emailId: z.uuid(), paid: z.boolean() })
  .strict();
export type EmailInvoicePayload = z.infer<typeof emailInvoicePayload>;

export const emailInvoiceKind = defineQueueKind("documents.email_invoice", {
  schema: emailInvoicePayload,
});
