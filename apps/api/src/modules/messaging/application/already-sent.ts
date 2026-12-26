import { emailFailReason } from "../../../platform/email-failure";
import type { Logger } from "../../../platform/logger";
import type { EmailPort } from "./ports";

/**
 * The email port for customer emails: `already_sent` counts as sent (B722). The first try's answer got
 * lost and the body changed since, like the owner's login email, so the customer has the email.
 */
export const countAlreadySent = (email: EmailPort, logger: Logger): EmailPort => ({
  send: async (message) => {
    try {
      return await email.send(message);
    } catch (error) {
      if (emailFailReason(error) !== "already_sent") throw error;
      logger.info("customer email was sent by an earlier try");
    }
  },
});
