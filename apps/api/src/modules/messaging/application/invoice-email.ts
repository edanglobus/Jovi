// Invoice email (B410, product spec F16): the customer gets the invoice's PDF in the business's
// name. Called by the documents queue handler; every value is the invoice's frozen copy.
// Spec: agent-os/specs/2026-12-22-2107-invoice-pdf-email
import { type Cents, formatMoney } from "@jovi/shared";
import type { EmailCap } from "../../../platform/email-cap";
import { escapeHtml } from "../../../platform/html";
import { composeCustomerEmail, type LogoUrl, type WebAddress } from "./customer-email";
import type { EmailPort, PostalAddress } from "./ports";

export interface InvoiceEmail {
  businessId: string;
  /** One per send or resend: a retry carries the same key and body, so it sends once. */
  emailId: string;
  to: string;
  business: { name: string; address: PostalAddress; logoId: string | null };
  number: number;
  totalCents: Cents;
  /** As it was when the email was asked for. `later`: marked paid after the send, so the PDF still
   * says it is due. */
  paid: "no" | "when_sent" | "later";
  pdf: Uint8Array;
}

interface Deps {
  email: EmailPort;
  emailCap: EmailCap;
  unsubscribeUrl: (businessId: string, email: string) => string;
  logoUrl?: LogoUrl | undefined;
  webAddress: WebAddress;
}

/**
 * Throws the provider's failure; the caller decides whether to try again. Over the daily cap it
 * throws `TryLater`, which the caller must pass on (B467).
 */
export const sendInvoiceEmail =
  ({ email, emailCap, unsubscribeUrl, logoUrl, webAddress }: Deps) =>
  async (invoice: InvoiceEmail): Promise<void> => {
    const { business, number } = invoice;
    const total = formatMoney(invoice.totalCents);
    const status = {
      no: [`Total ${total}, due on receipt.`, "The PDF is attached."],
      when_sent: [`${total} paid. Thank you.`, "The PDF is attached."],
      later: [`Total ${total}.`, "The invoice as sent is attached. It is marked paid. Thank you."],
    };
    const lines = [`Here is invoice ${number} from ${business.name}.`, ...status[invoice.paid]];
    const key = `invoice-${invoice.emailId}`;
    const prepared = composeCustomerEmail(
      { ...business, suppressed: false },
      {
        businessId: invoice.businessId,
        to: invoice.to,
        kind: "invoice",
        subject: `Invoice ${number} from ${business.name}`,
        text: lines.join("\n\n"),
        html: lines.map((line) => `<p>${escapeHtml(line)}</p>`).join(""),
        idempotencyKey: key,
        attachments: [
          { fileName: `invoice-${number}.pdf`, bytes: invoice.pdf, mimeType: "application/pdf" },
        ],
      },
      { unsubscribeUrl, logoUrl, webAddress },
    );
    // Can't happen: a sent invoice always has its address, and an invoice is never suppressed.
    if (prepared.outcome === "skipped") throw new Error(`invoice email: ${prepared.reason}`);
    await emailCap.takeOrWait({ kind: "invoice", businessId: invoice.businessId, key });
    await email.send(prepared.message);
  };
