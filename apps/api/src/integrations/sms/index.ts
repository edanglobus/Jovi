// Public API of the SMS integration. Pick the adapter from config, nowhere else.
import type { Config } from "../../platform/config";
import { createFakeSmsProvider } from "./fake";
import type { SmsProvider } from "./port";

export type { SmsMessage, SmsProvider, SmsSendResult } from "./port";
export { createFakeSmsProvider };

export function createSmsProvider(config: Config): SmsProvider {
  switch (config.SMS_PROVIDER) {
    case "fake":
      return createFakeSmsProvider();
    case "twilio":
      throw new Error("Twilio adapter is not built yet");
  }
}
