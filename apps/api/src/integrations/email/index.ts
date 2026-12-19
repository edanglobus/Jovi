// Public API of the email integration. Pick the adapter from config, nowhere else.
import type { Config } from "../../platform/config";
import { createFakeEmailSender } from "./fake";
import type { EmailSender } from "./port";
import { createResendEmailSender } from "./resend";

export type { EmailFailReason, EmailMessage, EmailSender, EmailSendResult } from "./port";
export { EmailSendFailed } from "./port";
export { createFakeEmailSender };

export function createEmailSender(
  config: Config,
  deps: { fetch?: typeof globalThis.fetch } = {},
): EmailSender {
  switch (config.EMAIL_PROVIDER) {
    case "fake":
      return createFakeEmailSender();
    case "resend":
      // loadConfig already requires both with resend; this guards a hand-made Config.
      if (!config.EMAIL_API_KEY || !config.EMAIL_FROM) {
        throw new Error("EMAIL_API_KEY and EMAIL_FROM are required with EMAIL_PROVIDER=resend");
      }
      return createResendEmailSender({
        apiKey: config.EMAIL_API_KEY,
        from: config.EMAIL_FROM,
        fetch: deps.fetch ?? globalThis.fetch,
      });
  }
}
