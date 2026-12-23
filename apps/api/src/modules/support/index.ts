// Module: support. Help and feedback (B327): saves feedback from the help screen and emails it
// to Jovi support. Publishes FeedbackSent (outbox) and listens to it itself.
// This file is the only public door into the module. Other modules import from here only.
import type { Db } from "../../platform/db";
import type { EmailCap } from "../../platform/email-cap";
import type { EventBus } from "../../platform/events";
import type { Logger } from "../../platform/logger";
import type { ErrorReporter } from "../../platform/monitoring";
import type { RateLimits } from "../../platform/rate-limit";
import { createSupportRepo } from "./adapters/db/support.repo";
import { mountSupportRoutes } from "./adapters/http/support.routes";
import { emailFeedback, type FeedbackSent } from "./application/email-feedback";
import type { EmailPort } from "./application/ports";
import { sendFeedback } from "./application/send-feedback";

export type { FeedbackSent };
export { mountSupportRoutes };

export function createSupportModule(deps: {
  db: Db;
  rateLimits: RateLimits;
  /** The email port (integrations/email EmailSender), wrapped by outsideTransaction. */
  email: EmailPort;
  /** Feedback emails count in the day too (B467). */
  emailCap: EmailCap;
  /** SUPPORT_EMAIL. Not set (only with the fake provider): feedback is saved, no email. */
  supportEmail: string | undefined;
  logger: Logger;
  errorReporter: ErrorReporter;
}) {
  const feedback = createSupportRepo(deps.db);
  return {
    sendFeedback: sendFeedback({ feedback, rateLimits: deps.rateLimits }),
    emailFeedback: emailFeedback({ feedback, ...deps }),
  };
}

/** The events support listens to. */
export function subscribeSupport(
  events: EventBus,
  support: ReturnType<typeof createSupportModule>,
) {
  // Written by support.send_feedback, after the commit.
  events.subscribe<FeedbackSent>("FeedbackSent", support.emailFeedback);
}
