// Documents' queue kind (B410): build, save and email one sent invoice. Queued by
// documents.send_invoice and resend_invoice, with no requester.
import { z } from "zod";
import { defineQueueKind } from "../../../platform/queue";

const emailInvoicePayload = z
  .object({
    invoiceId: z.uuid(),
    emailId: z.uuid(),
    paid: z.boolean(),
    // As it was when the email was asked for, so a retry has the same body under the same key.
    logoId: z.uuid().nullable(),
  })
  .strict();
export type EmailInvoicePayload = z.infer<typeof emailInvoicePayload>;

export const emailInvoiceKind = defineQueueKind("documents.email_invoice", {
  schema: emailInvoicePayload,
});
