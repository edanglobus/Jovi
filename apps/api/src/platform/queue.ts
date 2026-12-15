// Background work queue (B172): a queue item is written in the caller's transaction, then a
// worker runs one handler per kind with retries. Spec: agent-os/specs/2026-12-15-1030-job-queue
import { z } from "zod";
import type { Db, Query } from "./db";
import type { Logger } from "./logger";
import type { ErrorReporter } from "./monitoring";
import { startTimer } from "./timer";

/** How often the timer looks for due items. Technical default, not a product rule. */
export const QUEUE_POLL_MS = 10_000;
/** Items one run claims; the next run takes the rest. */
const MAX_PER_RUN = 10;
/** last_error keeps the error class and message only, never a payload value. */
const MAX_ERROR_CHARS = 500;

/** One queue item as a handler gets it. The payload holds ids only; the handler checks it. */
export interface QueueItem {
  id: string;
  businessId: string;
  kind: string;
  payload: unknown;
  tries: number;
}

/** Runs one item. Must be idempotent: a lease that ran out runs an item twice. */
export type QueueHandler = (item: QueueItem) => Promise<void>;

/**
 * Adds a queue item with the caller's `query`, so it commits or rolls back with the change.
 * `kind` is lower case with dots and underscores (`exports.build`); `payload` holds ids only.
 */
export async function enqueue(
  query: Query,
  item: { businessId: string; kind: string; payload: unknown; runAt?: string },
): Promise<void> {
  // $3::text::jsonb: the driver would send a bound string as one JSON string (learnings).
  await query("select platform.enqueue($1, $2, $3::text::jsonb, coalesce($4, now())) as id", [
    item.businessId,
    item.kind,
    JSON.stringify(item.payload),
    item.runAt ?? null,
  ]);
}

const claimedRow = z.object({
  id: z.string(),
  business_id: z.string(),
  kind: z.string(),
  payload: z.unknown(),
  tries: z.number(),
});

const errorText = (error: unknown) =>
  (error instanceof Error ? `${error.name}: ${error.message}` : String(error)).slice(
    0,
    MAX_ERROR_CHARS,
  );

export interface QueueWorker {
  /** Claims up to `limit` due items (any business) and runs their handlers. Never throws. */
  runDue(limit?: number): Promise<void>;
  /** Runs `runDue` every `intervalMs`, never two at once. Answers the function that stops it. */
  start(intervalMs?: number): () => void;
}

/** Runs queue items through `handlers` (kind -> handler). Claims and marks run with no caller. */
export function createQueueWorker(deps: {
  db: Db;
  handlers: Record<string, QueueHandler>;
  logger: Logger;
  errorReporter: ErrorReporter;
}): QueueWorker {
  const { db, handlers, logger, errorReporter } = deps;

  const runOne = async (claimed: unknown) => {
    const row = claimedRow.parse(claimed);
    const item: QueueItem = {
      id: row.id,
      businessId: row.business_id,
      kind: row.kind,
      payload: row.payload,
      tries: row.tries,
    };
    try {
      const handler = Object.hasOwn(handlers, item.kind) ? handlers[item.kind] : undefined;
      if (!handler) throw new Error(`no handler for kind ${item.kind}`);
      await handler(item);
    } catch (error) {
      const log = logger.child({ queueItemId: item.id, kind: item.kind, tries: item.tries });
      log.warn("queue item failed", { error });
      // queue_failed answers the new state: the SQL owns the try limit (5).
      const marked = await db.asSystem((query) =>
        query<{ state: string | null }>("select platform.queue_failed($1, $2) as state", [
          item.id,
          errorText(error),
        ]),
      );
      // Retries are normal; only a parked item needs a person.
      if (marked[0]?.state === "parked") {
        log.error("queue item parked", { error });
        errorReporter.capture(error, {
          queueItemId: item.id,
          kind: item.kind,
          businessId: item.businessId,
        });
      }
      return;
    }
    await db.asSystem((query) => query("select platform.queue_done($1)", [item.id]));
  };

  const runDue = async (limit = MAX_PER_RUN) => {
    try {
      const rows = await db.asSystem((query) =>
        query("select * from platform.claim_queue($1)", [limit]),
      );
      for (const row of rows) {
        // One item's failure never stops the next; a lost mark comes back after the lease.
        await runOne(row).catch((error: unknown) => {
          logger.error("queue mark failed", { error });
          errorReporter.capture(error, { step: "queue mark" });
        });
      }
    } catch (error) {
      logger.error("queue claim failed", { error });
      errorReporter.capture(error, { step: "queue claim" });
    }
  };

  const start = (intervalMs = QUEUE_POLL_MS) => startTimer(() => runDue(), intervalMs);

  return { runDue, start };
}
