// Event outbox (B76): an event is written in the same transaction as the change, then delivered
// after commit with retries. Spec: agent-os/specs/2026-12-15-0450-event-outbox
import { z } from "zod";
import type { Db, Query } from "./db";
import type { DomainEvent, EventBus } from "./events";
import type { Logger } from "./logger";
import type { ErrorReporter } from "./monitoring";
import { startTimer } from "./timer";
import { TryLater } from "./try-later";

/** How often the timer looks for due rows. Technical default, not a product rule. */
export const OUTBOX_POLL_MS = 10_000;
/**
 * Rows a request delivers right after its commit, while Cloud Run gives the CPU; the timer takes
 * the rest. Technical default, one for every handler (B249).
 */
export const REQUEST_DELIVER_MAX = 5;
/** Rows one timer run claims; the next run takes the rest. */
const MAX_PER_RUN = 50;
/** last_error keeps the error class and message only, never a payload value. */
const MAX_ERROR_CHARS = 500;

/** Writes the event with the caller's `query`, so it commits or rolls back with the change. */
export async function writeEvent(query: Query, event: DomainEvent): Promise<void> {
  // $4::text::jsonb: the driver would send a bound string as one JSON string (learnings).
  await query("select platform.add_event($1, $2, $3, $4::text::jsonb) as id", [
    event.businessId,
    event.name,
    event.occurredAt,
    JSON.stringify(event.payload),
  ]);
}

const claimedRow = z.object({
  id: z.string(),
  business_id: z.string(),
  name: z.string(),
  payload: z.unknown(),
  occurred_at: z.union([z.string(), z.date()]).transform((at) => new Date(at).toISOString()),
  attempts: z.number(),
});

const errorText = (error: unknown) =>
  (error instanceof Error ? `${error.name}: ${error.message}` : String(error)).slice(
    0,
    MAX_ERROR_CHARS,
  );

export interface OutboxDeliverer {
  /**
   * Claims up to `limit` due rows (any business) and runs their listeners. Never throws: the
   * timer and the request live on.
   */
  deliverDue(limit?: number): Promise<void>;
  /** Runs `deliverDue` every `intervalMs`, never two at once. Answers the function that stops it. */
  start(intervalMs?: number): () => void;
}

/** Delivers outbox rows through the bus's listeners. Claims and marks run with no caller. */
export function createOutboxDeliverer(deps: {
  db: Db;
  bus: EventBus;
  logger: Logger;
  errorReporter: ErrorReporter;
}): OutboxDeliverer {
  const { db, bus, logger, errorReporter } = deps;

  const deliverOne = async (claimed: unknown) => {
    const row = claimedRow.parse(claimed);
    const event: DomainEvent = {
      name: row.name,
      businessId: row.business_id,
      occurredAt: row.occurred_at,
      payload: row.payload,
    };
    try {
      await bus.publish(event);
    } catch (error) {
      const log = logger.child({ eventId: row.id, eventName: row.name, attempts: row.attempts });
      if (error instanceof TryLater) {
        const at = error.at.toISOString();
        await db.asSystem((query) => query("select platform.event_later($1, $2)", [row.id, at]));
        log.info("event waits", { until: at });
        return;
      }
      log.warn("event delivery failed", { error });
      // event_failed answers the new state: the SQL owns the attempt limit (10).
      const marked = await db.asSystem((query) =>
        query<{ state: string | null }>("select platform.event_failed($1, $2) as state", [
          row.id,
          errorText(error),
        ]),
      );
      // Retries are normal; only a row that gave up needs a person.
      if (marked[0]?.state === "failed") {
        log.error("event delivery gave up", { error });
        errorReporter.capture(error, {
          eventId: row.id,
          eventName: row.name,
          businessId: row.business_id,
        });
      }
      return;
    }
    await db.asSystem((query) => query("select platform.event_delivered($1)", [row.id]));
  };

  const deliverDue = async (limit = MAX_PER_RUN) => {
    try {
      const rows = await db.asSystem((query) =>
        query("select * from platform.claim_events($1)", [limit]),
      );
      for (const row of rows) {
        // One row's failure never stops the next; a lost mark comes back after the lease.
        await deliverOne(row).catch((error: unknown) => {
          logger.error("event mark failed", { error });
          errorReporter.capture(error, { step: "outbox mark" });
        });
      }
    } catch (error) {
      logger.error("outbox claim failed", { error });
      errorReporter.capture(error, { step: "outbox claim" });
    }
  };

  const start = (intervalMs = OUTBOX_POLL_MS) => startTimer(() => deliverDue(), intervalMs);

  return { deliverDue, start };
}
