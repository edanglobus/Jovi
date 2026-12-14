// Email port. Business code depends on this interface, never on a vendor SDK.
import { z } from "zod";

export interface EmailMessage {
  /** One address: every V0 email goes to one customer or one user. */
  to: string;
  subject: string;
  /** Plain text, always sent. */
  text: string;
  html?: string;
  /** Shown name, e.g. the business name. The address stays EMAIL_FROM's. */
  senderName?: string;
  replyTo?: string;
  /** Adds one-click unsubscribe headers (CAN-SPAM). */
  unsubscribeUrl?: string;
  /** A retry with the same key sends once. */
  idempotencyKey?: string;
}

export interface EmailSendResult {
  providerMessageId: string;
}

export interface EmailSender {
  send(message: EmailMessage): Promise<EmailSendResult>;
}

/**
 * - rejected: the provider refused this message. Do not retry as is
 * - not_allowed: our key or sender domain is wrong. Config problem, alert
 * - unavailable: try later
 */
export type EmailFailReason = "rejected" | "not_allowed" | "unavailable";

/** The message never holds the key, an address, the subject or the answer body (personal data). */
export class EmailSendFailed extends Error {
  readonly reason: EmailFailReason;
  readonly status: number | undefined;

  constructor(reason: EmailFailReason, status?: number) {
    super(
      status === undefined ? "Email provider call failed" : `Email provider answered ${status}`,
    );
    this.name = "EmailSendFailed";
    this.reason = reason;
    this.status = status;
  }
}

const plainEmail = z.email();
// No whitespace or <>: the URL goes inside a List-Unsubscribe header as <url>.
const headerSafeHttps = /^https:\/\/[^\s<>]+$/;

/**
 * Every adapter calls this first: replyTo and unsubscribeUrl end up in mail headers, so a bad
 * value is refused before any send (no header injection). The error holds no value.
 */
export function checkMessage(message: EmailMessage): void {
  const badReplyTo =
    message.replyTo !== undefined && !plainEmail.safeParse(message.replyTo).success;
  const badUnsubscribe =
    message.unsubscribeUrl !== undefined &&
    !(headerSafeHttps.test(message.unsubscribeUrl) && URL.canParse(message.unsubscribeUrl));
  if (badReplyTo || badUnsubscribe) throw new EmailSendFailed("rejected");
}
