import { type OutboxDeliverer, REQUEST_DELIVER_MAX } from "../../../platform/outbox";
import type { InvoicesRepo } from "./ports";

/** Freezes the invoice; the rules live in documents.send_invoice. Nothing is emailed until B335 slice 2. */
export const sendInvoice =
  ({ invoices, outbox }: { invoices: InvoicesRepo; outbox: Pick<OutboxDeliverer, "deliverDue"> }) =>
  async (...request: Parameters<InvoicesRepo["send"]>) => {
    const sent = await invoices.send(...request);
    // InvoiceSent was written with the send. Deliver it in the request; deliverDue never throws.
    if (sent.ok) await outbox.deliverDue(REQUEST_DELIVER_MAX);
    return sent;
  };
