// Every customer email goes out in the business's name with its postal address and an
// unsubscribe link (ADR 0020 point 4, CAN-SPAM). Unsubscribed addresses get only the receipt,
// the invoice and the estimate.
// With a logo, the html part starts with it next to the business name (B148).
// Spec: agent-os/specs/2026-12-15-1950-email-unsubscribe (B125), 2026-12-19-0026-on-the-way-email,
// 2026-12-21-0730-business-logo
import { legalUrls } from "@jovi/shared";
import { escapeHtml } from "../../../platform/html";
import { htmlFooter, textFooter } from "./email-footer";
import type { CustomerEmailMessage, EmailRepo, PostalAddress } from "./ports";

export interface CustomerEmail {
  businessId: string;
  to: string;
  kind: "receipt" | "invoice" | "estimate" | "review_request" | "on_the_way";
  subject: string;
  text: string;
  html?: string | undefined;
  /** From `ReplyAddress`. Required, so a new kind of email can't forget it. */
  replyTo: string | null;
  idempotencyKey?: string | undefined;
  attachments?: CustomerEmailMessage["attachments"];
}

export type PreparedEmail =
  | { outcome: "ready"; message: CustomerEmailMessage }
  | { outcome: "skipped"; reason: "suppressed" | "no_address" | "not_found" };

/** The files module's logo link (B148); null when the logo reader is off. Never logged. */
export type LogoUrl = (businessId: string, logoId: string) => string | null;

/** The owner's login email, where a customer's reply goes (B722); null: none. Never logged. */
export type ReplyAddress = (businessId: string) => Promise<string | null>;

/** The public web address the Privacy link opens on; null: no link (B325). */
export type WebAddress = string | null;

interface Deps {
  emails: EmailRepo;
  /** The full unsubscribe link for this business and address. */
  unsubscribeUrl: (businessId: string, email: string) => string;
  logoUrl?: LogoUrl | undefined;
  webAddress: WebAddress;
  replyAddress: ReplyAddress;
}

/** The logo (48 px, alt "" as the name is next to it) and the business name in one row. */
function htmlHeader(name: string, logo: string) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td><img src="${escapeHtml(logo)}" alt="" width="48" height="48" style="display:block;border-radius:8px"></td><td style="padding-left:12px;font-weight:600">${escapeHtml(name)}</td></tr></table>`;
}

// Moved to platform (B327) so every email listener shares one retry rule.
export { notRetriedReason } from "../../../platform/email-failure";

/** The customer needs these for the work they asked for, so unsubscribing does not stop them. */
const ALWAYS_SENT = new Set<CustomerEmail["kind"]>(["receipt", "invoice", "estimate"]);

/** The business facts a customer email needs (from the caller's context or a listener's read). */
export interface EmailBusiness {
  name: string;
  address: PostalAddress | null;
  suppressed: boolean;
  /** B148: the business's logo, shown at the top of the html part. */
  logoId?: string | null;
}

/**
 * Adds the footer and the sender, and the logo header when the business has a logo and the logo
 * link is on, or skips (no postal address, or unsubscribed).
 */
export function composeCustomerEmail(
  sender: EmailBusiness,
  email: CustomerEmail,
  { unsubscribeUrl, logoUrl, webAddress }: Pick<Deps, "unsubscribeUrl" | "logoUrl" | "webAddress">,
): PreparedEmail {
  const to = email.to.trim().toLowerCase();
  // CAN-SPAM needs the postal address in every customer email: none, no email (fail closed).
  if (!sender.address) return { outcome: "skipped", reason: "no_address" };
  if (sender.suppressed && !ALWAYS_SENT.has(email.kind))
    return { outcome: "skipped", reason: "suppressed" };
  const url = unsubscribeUrl(email.businessId, to);
  const links = { unsubscribe: url, privacy: legalUrls(webAddress)?.privacy ?? null };
  const logo = sender.logoId && logoUrl ? logoUrl(email.businessId, sender.logoId) : null;
  const header = logo ? htmlHeader(sender.name, logo) : "";
  return {
    outcome: "ready",
    message: {
      to,
      subject: email.subject,
      text: `${email.text}\n\n${textFooter(sender.name, sender.address, links)}`,
      ...(email.html === undefined
        ? {}
        : { html: header + email.html + htmlFooter(sender.name, sender.address, links) }),
      senderName: sender.name,
      unsubscribeUrl: url,
      ...(email.replyTo === null ? {} : { replyTo: email.replyTo }),
      ...(email.idempotencyKey === undefined ? {} : { idempotencyKey: email.idempotencyKey }),
      ...(email.attachments === undefined ? {} : { attachments: email.attachments }),
    },
  };
}

export const prepareCustomerEmail =
  ({ emails, replyAddress, ...links }: Deps) =>
  async (userId: string, email: Omit<CustomerEmail, "replyTo">): Promise<PreparedEmail> => {
    const to = email.to.trim().toLowerCase();
    const context = await emails.context(userId, email.businessId, to);
    if (context.outcome === "not_found") return { outcome: "skipped", reason: "not_found" };
    return composeCustomerEmail(
      context,
      { ...email, replyTo: await replyAddress(email.businessId) },
      links,
    );
  };
