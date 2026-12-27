// The only email port the customer emails get (B684): each one is counted for its business first.
// A plan or a number never stops an email. Only our own switch holds it, until the next UTC day.
// Spec: agent-os/specs/2026-12-25-2350-paid-features/b684.md
import { nextEmailDay } from "../../../platform/email-cap";
import { notRetriedReason } from "../../../platform/email-failure";
import { failureReason } from "../../../platform/errors";
import type { Logger } from "../../../platform/logger";
import { TryLater } from "../../../platform/try-later";
import { countAlreadySent } from "./already-sent";
import type { CountedEmailPort, EmailPort } from "./ports";

interface EmailUse {
  businessId: string;
  feature: "emails";
  key: string;
  as: "system";
}

/** What `billing` does for a paid feature. */
export interface EmailUses {
  take(use: EmailUse): Promise<"taken" | "not_in_plan" | "limit_reached" | "paused">;
  giveBack(use: EmailUse): Promise<unknown>;
}

/** Our own switch holds the customer emails. Waits like any `TryLater`; its own class so a log can say why. */
export class EmailsPaused extends TryLater {}

/** The provider did not take it. `TryLater` is its used up quota. After anything else it may have gone out. */
const isSurelyRefused = (error: unknown) =>
  error instanceof TryLater || notRetriedReason(error) !== undefined;

export function createCountedEmail(deps: {
  /** With `waitOnQuota`, so a used up quota comes as `TryLater`. */
  email: EmailPort;
  uses: EmailUses;
  logger: Logger;
}): CountedEmailPort {
  const { uses, logger } = deps;
  const email = countAlreadySent(deps.email, logger);
  return {
    send: async ({ businessId, message }) => {
      const use: EmailUse = {
        businessId,
        feature: "emails",
        key: message.idempotencyKey,
        as: "system",
      };
      const outcome = await uses.take(use).catch((error: unknown) => {
        // It still goes: a customer without a receipt is worse than one missing in a count.
        logger.warn("customer email not counted", { businessId, reason: failureReason(error) });
      });
      if (outcome === "paused") throw new EmailsPaused(nextEmailDay());
      try {
        await email.send(message);
      } catch (error) {
        if (outcome === "taken" && isSurelyRefused(error))
          await uses.giveBack(use).catch((failure: unknown) => {
            logger.warn("customer email not given back", {
              businessId,
              reason: failureReason(failure),
            });
          });
        throw error;
      }
    },
  };
}
