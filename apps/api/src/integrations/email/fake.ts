import type { EmailMessage, EmailSender } from "./port";

/** Keeps sent messages in memory. Used in tests, local dev and until B129 everywhere. */
export function createFakeEmailSender(): EmailSender & { sent: EmailMessage[] } {
  const sent: EmailMessage[] = [];
  return {
    sent,
    async send(message) {
      sent.push(message);
      return { providerMessageId: `fake-${sent.length}` };
    },
  };
}
