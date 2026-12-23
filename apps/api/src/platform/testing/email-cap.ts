import { createEmailCap } from "../email-cap";
import { createLogger } from "../logger";
import { createFakeErrorReporter } from "../monitoring";
import { createMemoryRateLimits } from "../rate-limit";

/** A daily email cap of its own (B467), for a test that is not about it. */
export const createTestEmailCap = () =>
  createEmailCap({
    rateLimits: createMemoryRateLimits(),
    logger: createLogger("fatal"),
    errorReporter: createFakeErrorReporter(),
  });
