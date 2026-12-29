// Every customer email goes out in the business's name with its postal address and an
// unsubscribe link (ADR 0020 point 4, CAN-SPAM). Unsubscribed addresses get only the receipt,
// the invoice and the estimate.
// The html part has the logo next to the business name (B148), or its initials: platform/email-html.ts.
// Spec: agent-os/specs/2026-12-15-1950-email-unsubscribe (B125), 2026-12-19-0026-on-the-way-email,
// 2026-12-21-0730-business-logo
import { legalUrls } from "@jovi/shared";
import { emailPage } from "../../../platform/email-html";
import { htmlFooter, questionsLine, textFooter } from "./email-footer";
import type { CustomerEmailMessage, EmailRepo, PostalAddress } from "./ports";

export interface CustomerEmail {
  businessId: string;
  to: string;
  kind: "receipt" | "invoice" | "estimate" | "review_request" | "on_the_way";
  subject: string;
  text: string;
  /** The heading, if any, and html made by platform/email-html.ts. */
  html?: { title?: string; body: string } | undefined;
  /** From `ReplyAddress`. Required, so a new kind of email can't forget it. */
  replyTo: string | null;
  idempotencyKey: string;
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

// Moved to platform (B327) so every email listener shares one retry rule.
export { notRetriedReason } from "../../../platform/email-failure";

/** The customer needs these for the work they asked for, so unsubscribing does not stop them. */
const ALWAYS_SENT = new Set<CustomerEmail["kind"]>(["receipt", "invoice", "estimate"]);

/** The business facts a customer email needs (from the caller's context or a listener's read). */
export interface EmailBusiness {
  name: string;
  address: PostalAddress | null;
  suppressed: boolean;
  /** Where a customer may call; not every email's facts have it. */
  phone?: string | null;
  /** B148: the business's logo, shown at the top of the html part. */
  logoId?: string | null;
}

/**
 * Adds how to ask, the footer, the sender and the frame, with the logo when the business has one and the logo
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
  const questions = questionsLine(sender.phone ?? null, email.replyTo !== null);
  return {
    outcome: "ready",
    message: {
      to,
      subject: email.subject,
      text: [
        email.text,
        ...(questions ? [questions] : []),
        textFooter(sender.name, sender.address, links),
      ].join("\n\n"),
      ...(email.html === undefined
        ? {}
        : {
            html: emailPage({
              from: { name: sender.name, logoUrl: logo },
              ...email.html,
              footer: htmlFooter(sender.name, sender.address, links, questions),
            }),
          }),
      senderName: sender.name,
      unsubscribeUrl: url,
      ...(email.replyTo === null ? {} : { replyTo: email.replyTo }),
      idempotencyKey: email.idempotencyKey,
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
