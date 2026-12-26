// Email port. Business code depends on this interface, never on a vendor SDK.
import { z } from "zod";

export interface EmailAttachment {
  /** Letters, digits, dot, dash and underscore only. */
  fileName: string;
  bytes: Uint8Array;
  mimeType: string;
}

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
  /** 1 MB in all at most. */
  attachments?: EmailAttachment[];
}

export interface EmailSendResult {
  providerMessageId: string;
}

export interface EmailSender {
  send(message: EmailMessage): Promise<EmailSendResult>;
}

/**
 * - rejected: this one email can't go out: the provider refused its address, or `checkMessage` its
 *   content. Do not retry as is, no alert
 * - not_allowed: our key, sender or request is wrong. Do not retry, alert
 * - quota: the provider's emails of the day or month are used up. Try the next UTC day, alert
 * - already_sent: the provider took another body under this idempotency key before, so this one does
 *   not go out (B722)
 * - unavailable: try later
 */
export type EmailFailReason = "rejected" | "not_allowed" | "quota" | "already_sent" | "unavailable";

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
const plainFileName = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/;
const ATTACHMENTS_MAX_BYTES = 1024 * 1024;

const badAttachments = (files: EmailAttachment[]) =>
  files.some((file) => !plainFileName.test(file.fileName)) ||
  files.reduce((sum, file) => sum + file.bytes.byteLength, 0) > ATTACHMENTS_MAX_BYTES;

/**
 * Every adapter calls this first: replyTo, unsubscribeUrl and file names end up in mail headers,
 * so a bad value (or too many bytes) is refused before any send (no header injection). The error holds no value.
 */
export function checkMessage(message: EmailMessage): void {
  const badReplyTo =
    message.replyTo !== undefined && !plainEmail.safeParse(message.replyTo).success;
  const badUnsubscribe =
    message.unsubscribeUrl !== undefined &&
    !(headerSafeHttps.test(message.unsubscribeUrl) && URL.canParse(message.unsubscribeUrl));
  if (badReplyTo || badUnsubscribe || badAttachments(message.attachments ?? []))
    throw new EmailSendFailed("rejected");
}
