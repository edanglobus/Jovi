import type { SmsMessage, SmsProvider } from "./port";

/** Keeps sent messages in memory. Used in tests and local dev. */
export function createFakeSmsProvider(): SmsProvider & { sent: SmsMessage[] } {
  const sent: SmsMessage[] = [];
  return {
    sent,
    async send(message) {
      sent.push(message);
      return { providerMessageId: `fake-${sent.length}` };
    },
  };
}
