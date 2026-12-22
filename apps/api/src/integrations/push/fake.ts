import type { PushMessage, PushReceipt, PushReceipts, PushSender } from "./port";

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

/** Answers the receipts a test set, else nothing (no receipt yet). Calls nothing. */
export function createFakePushReceipts(): PushReceipts & {
  receipts: Map<string, PushReceipt>;
  asked: string[][];
} {
  const receipts = new Map<string, PushReceipt>();
  const asked: string[][] = [];
  return {
    receipts,
    asked,
    async read(ticketIds) {
      asked.push([...ticketIds]);
      const answer = new Map<string, PushReceipt>();
      for (const id of ticketIds) {
        const receipt = receipts.get(id);
        if (receipt) answer.set(id, receipt);
      }
      return answer;
    },
  };
}
