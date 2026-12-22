// Expo push receipts (B360, F2): pg_cron plans one 'messaging.read_push_receipts' item per
// business every 15 minutes; this handler reads the receipts of its due tickets, forgets the
// phones Expo says are gone and logs the other errors. Nothing is sent again.
// Spec: agent-os/specs/2026-12-22-1603-push-receipts
import type { Logger } from "../../../platform/logger";
import type { ErrorReporter } from "../../../platform/monitoring";
import type { QueueItem } from "../../../platform/queue";
import type { PushReceipt, PushReceiptsPort, PushTicketsRepo } from "./ports";

interface Deps {
  pushTickets: PushTicketsRepo;
  pushReceipts: PushReceiptsPort;
  logger: Logger;
  errorReporter: ErrorReporter;
}

// Expo reads at most 1000 ids per call; the rest wait for the next item.
const maxIds = 1000;
// The push keys are broken: every push fails, so it is an error, not a warn.
const keyErrors = new Set(["InvalidCredentials", "MismatchSenderId"]);

const add = (counts: Record<string, number>, code: string) => {
  counts[code] = (counts[code] ?? 0) + 1;
};

/** Thrown to the reporter only: names the codes, never a token, ticket id or message. */
class PushKeysRefused extends Error {
  constructor(codes: string[]) {
    super(`Expo push receipts say the push keys are refused: ${codes.join(", ")}`);
    this.name = "PushKeysRefused";
  }
}

/** ok and other errors are done, DeviceNotRegistered is gone, no receipt yet waits. */
function sortReceipts(due: string[], receipts: Map<string, PushReceipt>) {
  const done: string[] = [];
  const gone: string[] = [];
  const errors: Record<string, number> = {};
  const keys: Record<string, number> = {};
  let ok = 0;
  let waiting = 0;
  for (const id of due) {
    const receipt = receipts.get(id);
    // No receipt yet: read again next time, until 24 hours.
    if (!receipt) waiting += 1;
    else if (receipt.ok) {
      ok += 1;
      done.push(id);
    } else if (receipt.error === "DeviceNotRegistered") gone.push(id);
    else {
      done.push(id);
      add(keyErrors.has(receipt.error) ? keys : errors, receipt.error);
    }
  }
  return { done, gone, errors, keys, ok, waiting };
}

/**
 * Runs one 'messaging.read_push_receipts' item. A receipts call or database error throws, so the
 * queue retries and every ticket stays. Logs counts, the item and business ids only.
 */
export const readPushReceipts =
  ({ pushTickets, pushReceipts, logger, errorReporter }: Deps) =>
  async (item: QueueItem<Record<string, never>>) => {
    const log = logger.child({ queueItemId: item.id, businessId: item.businessId });
    const due = await pushTickets.due(item.businessId, maxIds);
    if (due.length === 0) {
      // Still settle: the plan picked this business for tickets past 24 hours, which only go here.
      const { expired } = await pushTickets.settle(item.businessId, [], []);
      log.info("no push receipts due", { expired });
      return;
    }

    const { done, gone, errors, keys, ok, waiting } = sortReceipts(
      due,
      await pushReceipts.read(due),
    );
    const { forgotten, expired } = await pushTickets.settle(item.businessId, done, gone);

    if (Object.keys(errors).length > 0) log.warn("push receipts with errors", { errors });
    if (Object.keys(keys).length > 0) {
      const error = new PushKeysRefused(Object.keys(keys));
      log.error("push keys refused", { errors: keys });
      errorReporter.capture(error, {
        queueItemId: item.id,
        businessId: item.businessId,
        errors: keys,
      });
    }
    log.info("push receipts read", {
      ok,
      gone: gone.length,
      failed: done.length - ok,
      waiting,
      expired,
      forgotten,
    });
  };
