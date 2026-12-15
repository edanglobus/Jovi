import { checkMessage, type EmailMessage, type EmailSender } from "./port";

/** Keeps sent messages in memory. Used in tests, local dev and until B129 everywhere. */
export function createFakeEmailSender(): EmailSender & { sent: EmailMessage[] } {
  const sent: EmailMessage[] = [];
  return {
    sent,
    async send(message) {
      checkMessage(message);
      // A copy, so a caller changing its object later can't change what tests read.
      sent.push(structuredClone(message));
      return { providerMessageId: `fake-${sent.length}` };
    },
  };
}
