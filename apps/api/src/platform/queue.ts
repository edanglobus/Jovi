// Background work queue (B172): a queue item is written in the caller's transaction, then a
// worker runs one handler per kind with retries, a time limit and a payload check (B200).
// Specs: agent-os/specs/2026-12-15-1030-job-queue, agent-os/specs/2026-12-15-1735-queue-hardening
import { z } from "zod";
import type { Db, Query } from "./db";
import { type Logger, scrub } from "./logger";
import type { ErrorReporter } from "./monitoring";
import { startTimer } from "./timer";
import { TryLater } from "./try-later";

/** How often the timer looks for due items. Technical default, not a product rule. */
export const QUEUE_POLL_MS = 10_000;
/**
 * How long one handler may run before its row is marked failed and the worker moves on: half
 * the 10 minute lease, so another instance never claims an item its worker still holds.
 */
export const QUEUE_HANDLER_LIMIT_MS = 5 * 60_000;
/** Items one run claims; the next run takes the rest. */
const MAX_PER_RUN = 10;
/** last_error keeps the error class and message only (scrubbed), never a payload value. */
const MAX_ERROR_CHARS = 500;
/** The SQL rule for kind names (platform.queue check). */
const KIND_NAME = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)*$/;

/** The parts of a zod schema's definition the path walk reads (zod 4 `_zod.def`). */
interface SchemaDef {
  type: string;
  shape?: Record<string, SchemaNode>;
  innerType?: SchemaNode;
  in?: SchemaNode;
  element?: SchemaNode;
}
interface SchemaNode {
  _zod: { def: SchemaDef };
}

/** Wrappers whose inner schema holds the keys. */
const WRAPPERS = new Set(["optional", "nullable", "default", "prefault", "readonly", "catch"]);

/**
 * An issue path with every key the schema does not name (record or map keys, which are data)
 * shown as `*`. Array indexes stay. After a step the walk cannot follow, all keys are `*`.
 */
const safePath = (schema: SchemaNode, path: PropertyKey[]): string => {
  let node: SchemaNode | undefined = schema;
  const parts = path.map((segment) => {
    while (node && (WRAPPERS.has(node._zod.def.type) || node._zod.def.type === "pipe")) {
      node = node._zod.def.innerType ?? node._zod.def.in;
    }
    const def: SchemaDef | undefined = node?._zod.def;
    if (def?.type === "array" && typeof segment === "number") {
      node = def.element;
      return String(segment);
    }
    if (
      def?.type === "object" &&
      typeof segment === "string" &&
      def.shape &&
      segment in def.shape
    ) {
      node = def.shape[segment];
      return segment;
    }
    node = undefined;
    return "*";
  });
  return parts.join(".") || "(root)";
};

/** A payload that does not match its kind's schema. Names the kind and paths, never a value. */
export class QueuePayloadInvalid extends Error {
  override name = "QueuePayloadInvalid";
  constructor(kind: string, schema: z.ZodType, error: z.ZodError) {
    const node = schema as unknown as SchemaNode;
    const paths = error.issues.map((issue) => safePath(node, issue.path));
    super(`payload for ${kind} does not match at ${[...new Set(paths)].join(", ")}`);
  }
}

/** A handler that ran past the time limit. */
export class QueueTimeout extends Error {
  override name = "QueueTimeout";
  constructor(limitMs: number) {
    super(`handler ran over ${limitMs} ms`);
  }
}

/**
 * One kind of work: its name and its payload (ids only). The action a caller needs to add it is
 * its `platform.queue_kinds` row, added by the module's migration.
 */
export interface QueueKind<Payload> {
  name: string;
  schema: z.ZodType<Payload>;
}

const kindNames = new Set<string>();

/** Declares a kind once. Modules keep their kinds in their own folder. */
export function defineQueueKind<Payload>(
  name: string,
  options: { schema: z.ZodType<Payload> },
): QueueKind<Payload> {
  if (!KIND_NAME.test(name)) throw new Error(`queue kind ${name} must be lower case with dots`);
  // Two kinds with one name would share rows, and the worker would run one with the other's schema.
  if (kindNames.has(name)) throw new Error(`queue kind ${name} is already defined`);
  kindNames.add(name);
  return { name, schema: options.schema };
}

const parsePayload = <Payload>(kind: QueueKind<Payload>, payload: unknown): Payload => {
  const parsed = kind.schema.safeParse(payload);
  if (!parsed.success) throw new QueuePayloadInvalid(kind.name, kind.schema, parsed.error);
  return parsed.data;
};

/** One queue item as a handler gets it, with its payload already checked. */
export interface QueueItem<Payload = unknown> {
  id: string;
  businessId: string;
  kind: string;
  payload: Payload;
  tries: number;
}

/**
 * Runs one item. Must be idempotent: a lease that ran out, or a timed-out handler that ignores
 * `signal`, runs an item twice. Pass `signal` to vendor calls. A thrown error's message is saved
 * in `last_error` and logged, so it must not carry payload values or personal data (name the
 * id, not the customer); phone numbers and emails are scrubbed as a backstop. A thrown `TryLater`
 * is no failure: the item waits until its time.
 */
export type QueueRun<Payload> = (
  item: QueueItem<Payload>,
  context: { signal: AbortSignal },
) => Promise<void>;

/** One worker entry: a kind and the function that runs its items. */
export interface QueueHandlerEntry {
  kind: QueueKind<unknown>;
  run: QueueRun<unknown>;
}

export function queueHandler<Payload>(
  kind: QueueKind<Payload>,
  run: QueueRun<Payload>,
): QueueHandlerEntry {
  // Safe: the worker parses each payload with this same `kind.schema` before calling `run`.
  return { kind, run } as unknown as QueueHandlerEntry;
}

/**
 * Adds a queue item with the caller's `query`, so it commits or rolls back with the change.
 * The payload is checked first (no query on a mismatch); the database reads the kind's action
 * from `platform.queue_kinds` and checks it (a kind with no row is refused).
 */
export async function enqueue<Payload>(
  query: Query,
  kind: QueueKind<Payload>,
  item: { businessId: string; payload: Payload; runAt?: string },
): Promise<void> {
  const payload = parsePayload(kind, item.payload);
  // $3::text::jsonb: the driver would send a bound string as one JSON string (learnings).
  // A null run_at means now (platform.enqueue).
  await query("select platform.enqueue($1, $2, $3::text::jsonb, $4)", [
    item.businessId,
    kind.name,
    JSON.stringify(payload),
    item.runAt ?? null,
  ]);
}

/**
 * Runs `run` with a signal, raced against `limitMs`. Past it the signal aborts and this throws
 * `QueueTimeout`; the handler's later end is ignored. The timer is cleared either way.
 */
async function runWithLimit(
  run: (signal: AbortSignal) => Promise<void>,
  limitMs: number,
): Promise<void> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      const error = new QueueTimeout(limitMs);
      controller.abort(error);
      reject(error);
    }, limitMs);
    timer.unref?.();
  });
  // A handler that fails after its timeout must not become an unhandled rejection.
  limit.catch(() => undefined);
  try {
    // Started in a promise, so a handler that throws before its first await still clears the timer.
    const work = Promise.resolve().then(() => run(controller.signal));
    work.catch(() => undefined);
    await Promise.race([work, limit]);
  } finally {
    clearTimeout(timer);
  }
}

const claimedRow = z.object({
  id: z.string(),
  business_id: z.string(),
  kind: z.string(),
  payload: z.unknown(),
  tries: z.number(),
  // claim_queue never answers a `dropped` row (its requester lost the right): no handler runs.
  state: z.enum(["waiting", "parked"]),
});

/** The id and kind of a claimed row, read before the full parse so any report can name them. */
const rowRef = (claimed: unknown) => {
  const ref = z
    .object({ id: z.string().optional(), kind: z.string().optional() })
    .safeParse(claimed);
  return ref.success ? { queueItemId: ref.data.id, kind: ref.data.kind } : {};
};

// Scrubbed with the logger's patterns before the cut, so a cut never splits a phone number.
const errorText = (error: unknown) =>
  scrub(error instanceof Error ? `${error.name}: ${error.message}` : String(error)).slice(
    0,
    MAX_ERROR_CHARS,
  );

export interface QueueWorker {
  /** Runs up to `limit` due items (any business), claiming one at a time. Never throws. */
  runDue(limit?: number): Promise<void>;
  /** Runs `runDue` every `intervalMs`, never two at once. Answers the function that stops it. */
  start(intervalMs?: number): () => void;
}

/**
 * Runs queue items through `handlers` (one per kind). Claims and marks run with no caller;
 * handlers run outside any transaction, so `outsideTransaction` ports work in them.
 */
export function createQueueWorker(deps: {
  db: Db;
  handlers: QueueHandlerEntry[];
  /** For tests only; defaults to `QUEUE_HANDLER_LIMIT_MS`. */
  handlerLimitMs?: number | undefined;
  logger: Logger;
  errorReporter: ErrorReporter;
}): QueueWorker {
  const { db, logger, errorReporter } = deps;
  const limitMs = deps.handlerLimitMs ?? QUEUE_HANDLER_LIMIT_MS;
  const handlers = new Map<string, QueueHandlerEntry>();
  for (const entry of deps.handlers) {
    if (handlers.has(entry.kind.name)) throw new Error(`two handlers for kind ${entry.kind.name}`);
    handlers.set(entry.kind.name, entry);
  }

  const runOne = async (claimed: unknown) => {
    const row = claimedRow.parse(claimed);
    const item: QueueItem = {
      id: row.id,
      businessId: row.business_id,
      kind: row.kind,
      payload: row.payload,
      tries: row.tries,
    };
    const ids = { queueItemId: item.id, kind: item.kind, businessId: item.businessId };
    // claim_queue parked it: its lease ran out on the 5th try (the worker crashed or hung).
    if (row.state === "parked") {
      const error = new Error("queue item lease ran out after 5 tries");
      logger.error("queue item parked", { ...ids, tries: item.tries, error });
      errorReporter.capture(error, ids);
      return;
    }
    try {
      const entry = handlers.get(item.kind);
      if (!entry) throw new Error(`no handler for kind ${item.kind}`);
      // SQL-written rows (pg_cron) skip enqueue's check, so the worker checks again.
      const checked = { ...item, payload: parsePayload(entry.kind, item.payload) };
      await runWithLimit((signal) => entry.run(checked, { signal }), limitMs);
    } catch (error) {
      const log = logger.child({ queueItemId: item.id, kind: item.kind, tries: item.tries });
      if (error instanceof TryLater) {
        const at = error.at.toISOString();
        await db.asSystem((query) => query("select platform.queue_later($1, $2)", [item.id, at]));
        log.info("queue item waits", { until: at });
        return;
      }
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
        errorReporter.capture(error, ids);
      }
      return;
    }
    await db.asSystem((query) => query("select platform.queue_done($1)", [item.id]));
  };

  // Claims one item at a time: each lease starts when its item starts, so a long item never
  // lets the lease of a later one run out (another instance would then run it twice).
  const claimOne = () =>
    db.asSystem((query) => query("select * from platform.claim_queue($1)", [1]));

  const runDue = async (limit = MAX_PER_RUN) => {
    for (let n = 0; n < limit; n += 1) {
      let rows: unknown[];
      try {
        rows = await claimOne();
      } catch (error) {
        logger.error("queue claim failed", { error });
        errorReporter.capture(error, { step: "queue claim" });
        return;
      }
      const [row] = rows;
      if (row === undefined) return;
      // One item's failure never stops the next; a lost mark comes back after the lease.
      await runOne(row).catch((error: unknown) => {
        const ref = rowRef(row);
        logger.error("queue mark failed", { ...ref, error });
        errorReporter.capture(error, { step: "queue mark", ...ref });
      });
    }
  };

  const start = (intervalMs = QUEUE_POLL_MS) => startTimer(() => runDue(), intervalMs);

  return { runDue, start };
}
