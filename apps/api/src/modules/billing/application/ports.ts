// What the billing use cases need from the outside. Adapters implement these.

/** A plain text email to our own inbox: no html, no unsubscribe link. */
export interface OpsEmailMessage {
  to: string;
  subject: string;
  text: string;
  idempotencyKey: string;
}

/** The email port (integrations/email EmailSender), wrapped by outsideTransaction. */
export interface EmailPort {
  send(message: OpsEmailMessage): Promise<unknown>;
}
