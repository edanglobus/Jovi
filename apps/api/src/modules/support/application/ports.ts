// What the support use cases need from the outside. Adapters implement these.
import type { FeedbackInput, SentFeedback } from "@jovi/shared";

/** What one send did: saved now, a repeat of a saved one, the key reused, or not a member. */
export type SendOutcome =
  | { outcome: "sent"; feedback: SentFeedback }
  | { outcome: "repeat"; feedback: SentFeedback }
  | { outcome: "reused" }
  | { outcome: "not_found" };

/** What the support email says about one feedback (read with no caller). */
export interface FeedbackFacts {
  feedbackId: string;
  businessId: string;
  businessName: string;
  senderId: string;
  /** Null once the sender was removed from the business. */
  senderName: string | null;
  screen: string;
  appVersion: string;
  device: string;
  text: string;
  /** UTC ISO. */
  createdAt: string;
}

/** Before any count is spent: not a member now, a repeat of a saved send, the key reused, or new. */
export type SendCheck =
  | { outcome: "not_found" }
  | { outcome: "repeat"; feedback: SentFeedback }
  | { outcome: "reused" }
  | { outcome: "new" };

export interface FeedbackRepo {
  /**
   * Runs as the caller and saves nothing: live membership, then the Idempotency-Key. A new key's
   * claim is rolled back, so `send` claims it for real.
   */
  check(
    userId: string,
    request: { businessId: string; key: string; requestHash: string },
  ): Promise<SendCheck>;
  /** Runs as the caller, once per Idempotency-Key. The row and FeedbackSent commit together. */
  send(
    userId: string,
    request: { businessId: string; input: FeedbackInput; key: string; requestHash: string },
  ): Promise<SendOutcome>;
  /** With no caller (the FeedbackSent listener). */
  emailFacts(feedbackId: string): Promise<FeedbackFacts | null>;
}

/** A plain text email to our own inbox: no html, no unsubscribe link. */
export interface SupportEmailMessage {
  to: string;
  subject: string;
  text: string;
  idempotencyKey: string;
}

/** The email port (integrations/email EmailSender), wrapped by outsideTransaction. */
export interface EmailPort {
  send(message: SupportEmailMessage): Promise<unknown>;
}
