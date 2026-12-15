// Every customer email goes out in the business's name with its postal address and an
// unsubscribe link (ADR 0020 point 4, CAN-SPAM). Unsubscribed addresses get no review request;
// a receipt still goes. Spec: agent-os/specs/2026-12-15-1950-email-unsubscribe
import { escapeHtml } from "./html";
import type { CustomerEmailMessage, EmailRepo, PostalAddress } from "./ports";

export interface CustomerEmail {
  businessId: string;
  to: string;
  kind: "receipt" | "review_request";
  subject: string;
  text: string;
  html?: string | undefined;
  idempotencyKey?: string | undefined;
}

export type PreparedEmail =
  | { outcome: "ready"; message: CustomerEmailMessage }
  | { outcome: "skipped"; reason: "suppressed" | "no_address" | "not_found" };

interface Deps {
  emails: EmailRepo;
  /** The full unsubscribe link for this business and address. */
  unsubscribeUrl: (businessId: string, email: string) => string;
}

/** Postal lines: street[, unit], "city, region postal", country. */
const addressLines = (address: PostalAddress) => [
  address.unit ? `${address.street}, ${address.unit}` : address.street,
  `${address.city}, ${address.region} ${address.postal_code}`,
  address.country,
];

const why = (name: string) => `You get this email because you gave your email to ${name}.`;

function textFooter(name: string, address: PostalAddress, url: string) {
  return ["--", name, ...addressLines(address), why(name), `Unsubscribe: ${url}`].join("\n");
}

function htmlFooter(name: string, address: PostalAddress, url: string) {
  const lines = [name, ...addressLines(address)].map(escapeHtml).join("<br>");
  return `<hr><p>${lines}</p><p>${escapeHtml(why(name))}<br><a href="${escapeHtml(url)}">Unsubscribe</a></p>`;
}

export const prepareCustomerEmail =
  ({ emails, unsubscribeUrl }: Deps) =>
  async (userId: string, email: CustomerEmail): Promise<PreparedEmail> => {
    const to = email.to.trim().toLowerCase();
    const context = await emails.context(userId, email.businessId, to);
    if (context.outcome === "not_found") return { outcome: "skipped", reason: "not_found" };
    // CAN-SPAM needs the postal address in every customer email: none, no email (fail closed).
    if (!context.address) return { outcome: "skipped", reason: "no_address" };
    if (context.suppressed && email.kind === "review_request")
      return { outcome: "skipped", reason: "suppressed" };
    const url = unsubscribeUrl(email.businessId, to);
    return {
      outcome: "ready",
      message: {
        to,
        subject: email.subject,
        text: `${email.text}\n\n${textFooter(context.name, context.address, url)}`,
        ...(email.html === undefined
          ? {}
          : { html: email.html + htmlFooter(context.name, context.address, url) }),
        senderName: context.name,
        unsubscribeUrl: url,
        ...(email.idempotencyKey === undefined ? {} : { idempotencyKey: email.idempotencyKey }),
      },
    };
  };
