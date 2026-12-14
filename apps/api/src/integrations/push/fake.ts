import type { PushMessage, PushSender } from "./port";

/** Keeps sent pushes in memory. Used in tests and local dev. */
export function createFakePushSender(): PushSender & { sent: PushMessage[] } {
  const sent: PushMessage[] = [];
  return {
    sent,
    async send(message) {
      sent.push(message);
    },
  };
}
