// Every customer email goes out in the business's name with its postal address and an
// unsubscribe link (ADR 0020 point 4, CAN-SPAM). Unsubscribed addresses get only the receipt.
// Spec: agent-os/specs/2026-12-15-1950-email-unsubscribe (B125), 2026-12-19-0026-on-the-way-email
import { escapeHtml } from "./html";
import type { CustomerEmailMessage, EmailRepo, PostalAddress } from "./ports";

export interface CustomerEmail {
  businessId: string;
  to: string;
  kind: "receipt" | "review_request" | "on_the_way";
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

/**
 * The provider's answer when a retry can't fix it (EmailSendFailed reasons rejected and
 * not_allowed, checked by shape), else undefined: the listener rethrows so the outbox retries.
 */
export function notRetriedReason(error: unknown): string | undefined {
  const reason = (error as { reason?: unknown } | null)?.reason;
  return reason === "rejected" || reason === "not_allowed" ? reason : undefined;
}

/** The business facts a customer email needs (from the caller's context or a listener's read). */
export interface EmailBusiness {
  name: string;
  address: PostalAddress | null;
  suppressed: boolean;
}

/** Adds the footer and the sender, or skips (no postal address, or unsubscribed). */
export function composeCustomerEmail(
  sender: EmailBusiness,
  email: CustomerEmail,
  unsubscribeUrl: Deps["unsubscribeUrl"],
): PreparedEmail {
  const to = email.to.trim().toLowerCase();
  // CAN-SPAM needs the postal address in every customer email: none, no email (fail closed).
  if (!sender.address) return { outcome: "skipped", reason: "no_address" };
  if (sender.suppressed && email.kind !== "receipt")
    return { outcome: "skipped", reason: "suppressed" };
  const url = unsubscribeUrl(email.businessId, to);
  return {
    outcome: "ready",
    message: {
      to,
      subject: email.subject,
      text: `${email.text}\n\n${textFooter(sender.name, sender.address, url)}`,
      ...(email.html === undefined
        ? {}
        : { html: email.html + htmlFooter(sender.name, sender.address, url) }),
      senderName: sender.name,
      unsubscribeUrl: url,
      ...(email.idempotencyKey === undefined ? {} : { idempotencyKey: email.idempotencyKey }),
    },
  };
}

export const prepareCustomerEmail =
  ({ emails, unsubscribeUrl }: Deps) =>
  async (userId: string, email: CustomerEmail): Promise<PreparedEmail> => {
    const to = email.to.trim().toLowerCase();
    const context = await emails.context(userId, email.businessId, to);
    if (context.outcome === "not_found") return { outcome: "skipped", reason: "not_found" };
    return composeCustomerEmail(context, email, unsubscribeUrl);
  };
