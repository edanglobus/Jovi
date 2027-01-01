// Invoice email (B410, product spec F16): the customer gets the invoice's PDF in the business's
// name. Called by the documents queue handler; every value is the invoice's frozen copy.
// Spec: agent-os/specs/2026-12-22-2107-invoice-pdf-email
import { type Cents, formatMoney } from "@jovi/shared";
import type { EmailCap } from "../../../platform/email-cap";
import { emailAmount, emailLine } from "../../../platform/email-html";
import {
  composeCustomerEmail,
  type LogoUrl,
  type ReplyAddress,
  type WebAddress,
} from "./customer-email";
import { streetOf } from "./email-words";
import type { CountedEmailPort, PostalAddress } from "./ports";

export interface InvoiceEmail {
  businessId: string;
  /** One per send or resend: a retry carries the same key and body, so it sends once. */
  emailId: string;
  to: string;
  business: {
    name: string;
    address: PostalAddress;
    phone?: string | null;
    logoId: string | null;
  };
  number: number;
  totalCents: Cents;
  /** As it was when the email was asked for. */
  paid: boolean;
  /** Where the work was; null: none saved. */
  jobAddress: string | null;
  pdf: Uint8Array;
}

interface Deps {
  email: CountedEmailPort;
  emailCap: EmailCap;
  unsubscribeUrl: (businessId: string, email: string) => string;
  logoUrl?: LogoUrl | undefined;
  webAddress: WebAddress;
  replyAddress: ReplyAddress;
}

/**
 * Throws the provider's failure; the caller decides whether to try again. Over the daily cap it
 * throws `TryLater`, which the caller must pass on (B467).
 */
export const sendInvoiceEmail =
  ({ email, emailCap, unsubscribeUrl, logoUrl, webAddress, replyAddress }: Deps) =>
  async (invoice: InvoiceEmail): Promise<void> => {
    const { business, number } = invoice;
    const total = formatMoney(invoice.totalCents);
    const street = streetOf(invoice.jobAddress);
    // It can be for a company, so no first name.
    const hello = "Hello,";
    const intro = `Here is invoice ${number} from ${business.name}${street ? ` for the work at ${street}` : ""}. The PDF is attached.`;
    const state = invoice.paid ? `${total} paid. Thank you.` : `Total ${total}, due on receipt.`;
    const key = `invoice-${invoice.emailId}`;
    const prepared = composeCustomerEmail(
      { ...business, suppressed: false },
      {
        businessId: invoice.businessId,
        to: invoice.to,
        kind: "invoice",
        subject: `Invoice ${number} from ${business.name}`,
        text: [hello, intro, state].join("\n\n"),
        html: {
          body: [
            emailLine(hello),
            emailLine(intro),
            emailAmount(total, invoice.paid ? "Paid. Thank you." : "Due on receipt"),
          ].join(""),
        },
        replyTo: await replyAddress(invoice.businessId),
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
    await email.send({ businessId: invoice.businessId, message: prepared.message });
  };
