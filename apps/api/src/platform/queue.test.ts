// Spec: agent-os/specs/2026-12-15-1030-job-queue (acceptance "Worker"), and
// agent-os/specs/2026-12-15-1735-queue-hardening (payload schema, time limit, outside a transaction)
// and agent-os/specs/2026-12-15-2110-queue-kinds-table (the action lives in SQL).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { createFakeDb, insideTransaction } from "./db";
import { createLogger } from "./logger";
import { createFakeErrorReporter } from "./monitoring";
import { outsideTransaction } from "./outside-transaction";
import {
  createQueueWorker,
  defineQueueKind,
  enqueue,
  QUEUE_HANDLER_LIMIT_MS,
  type QueueItem,
  QueuePayloadInvalid,
  queueHandler,
} from "./queue";

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const EXPORT_ID = "0193b6a0-7c00-7000-8000-0000000000e1";
const OWNER = "0193b6a0-7c00-7000-8000-0000000000a1";

const exportsBuild = defineQueueKind("exports.build", {
  schema: z.object({ exportId: z.string().uuid() }),
});
type ExportItem = QueueItem<{ exportId: string }>;
type Run = (item: ExportItem, context: { signal: AbortSignal }) => Promise<void>;

/** A row as `platform.claim_queue` answers it (tries already counted for this run). */
const row = (n: number, tries = 1, kind = "exports.build", state = "waiting") => ({
  id: `0193b6a0-7c00-7000-8000-0000000000f${n}`,
  business_id: BUSINESS,
  kind,
  payload: { exportId: EXPORT_ID },
  tries,
  state,
  run_at: "2026-12-15T10:40:00.000Z",
});

type Row = ReturnType<typeof row>;

/**
 * A database that hands out the given rows as they are claimed and keeps what the worker marks. queue_failed
 * answers 'parked' at 5 tries, like the SQL, unless `failedAnswer` says otherwise. With
 * `markError`, queue_done throws it. Log lines are kept in `lines`.
 */
function setup(
  rows: Row[],
  handlers: { "exports.build": Run },
  options: { failedAnswer?: string | null; markError?: Error; handlerLimitMs?: number } = {},
) {
  const { failedAnswer, markError, handlerLimitMs } = options;
  // Each claim takes the next `max` rows ($1), like the SQL; later claims find none left.
  const due = [...rows];
  const db = createFakeDb((text, params) => {
    if (text.includes("claim_queue")) return due.splice(0, Number(params[0]));
    if (text.includes("queue_done") && markError) throw markError;
    if (text.includes("queue_failed")) {
      if (failedAnswer !== undefined) return [{ state: failedAnswer }];
      const tries = rows.find((r) => r.id === params[0])?.tries ?? 0;
      return [{ state: tries >= 5 ? "parked" : "waiting" }];
    }
    return [];
  });
  const reporter = createFakeErrorReporter();
  const lines: { severity: string; message: string }[] = [];
  const worker = createQueueWorker({
    db,
    handlers: [queueHandler(exportsBuild, handlers["exports.build"])],
    handlerLimitMs,
    logger: createLogger("debug", {}, (line) => lines.push(JSON.parse(line))),
    errorReporter: reporter,
  });
  const marks = (word: string) => db.calls.filter((call) => call.text.includes(word));
  return { worker, db, reporter, marks, lines };
}

describe("queue worker", () => {
  it("given a due item with a handler for its kind, when the worker runs, then the handler gets the item and the row is marked done", async () => {
    const seen: ExportItem[] = [];
    const { worker, marks } = setup([row(1)], {
      "exports.build": async (item) => {
        seen.push(item);
      },
    });

    await worker.runDue();

    expect(seen).toEqual([
      {
        id: row(1).id,
        businessId: BUSINESS,
        kind: "exports.build",
        payload: { exportId: EXPORT_ID },
        tries: 1,
      },
    ]);
    expect(marks("queue_done").map((call) => call.params[0])).toEqual([row(1).id]);
    expect(marks("queue_failed")).toHaveLength(0);
  });

  it("given several due items, when the worker runs, then it claims one item at a time, each only after the one before it is marked, so no lease runs out while earlier items run", async () => {
    const { worker, db } = setup([row(1), row(2), row(3)], {
      "exports.build": async () => undefined,
    });

    await worker.runDue();

    const steps = db.calls
      .filter((call) => /claim_queue|queue_done/.test(call.text))
      .map((call) =>
        call.text.includes("claim_queue") ? `claim ${call.params[0]}` : `done ${call.params[0]}`,
      );
    expect(steps).toEqual([
      "claim 1",
      `done ${row(1).id}`,
      "claim 1",
      `done ${row(2).id}`,
      "claim 1",
      `done ${row(3).id}`,
      "claim 1",
    ]);
  });

  it("given more due items than the limit, when the worker runs, then it runs only `limit` items and leaves the rest for the next run", async () => {
    const seen: string[] = [];
    const { worker } = setup([row(1), row(2), row(3)], {
      "exports.build": async (item) => {
        seen.push(item.id);
      },
    });

    await worker.runDue(2);

    expect(seen).toEqual([row(1).id, row(2).id]);
  });

  it("given a handler that throws, when the worker runs, then the row is marked failed with the error and the next item still runs", async () => {
    let first = true;
    const { worker, marks } = setup([row(1), row(2)], {
      "exports.build": async () => {
        if (first) {
          first = false;
          throw new Error("sheet too big");
        }
      },
    });

    await worker.runDue();

    const failed = marks("queue_failed");
    expect(failed.map((call) => call.params[0])).toEqual([row(1).id]);
    expect(String(failed[0]?.params[1])).toContain("sheet too big");
    expect(marks("queue_done").map((call) => call.params[0])).toEqual([row(2).id]);
  });

  it('given an item whose kind has no handler, when the worker runs, then the row is marked failed with "no handler" and no other handler runs', async () => {
    const other = vi.fn(async () => undefined);
    const { worker, marks } = setup([row(1, 1, "storage.cleanup")], { "exports.build": other });

    await worker.runDue();

    const failed = marks("queue_failed");
    expect(failed.map((call) => call.params[0])).toEqual([row(1).id]);
    expect(String(failed[0]?.params[1])).toContain("no handler");
    expect(other).not.toHaveBeenCalled();
    expect(marks("queue_done")).toHaveLength(0);
  });

  it("given an item that fails for the 5th time, when `queue_failed` answers `parked`, then the error is reported once with id, kind and business id and no payload value", async () => {
    const { worker, reporter } = setup([row(1, 5)], {
      "exports.build": async () => {
        throw new Error("sheet too big");
      },
    });

    await worker.runDue();

    expect(reporter.captured).toHaveLength(1);
    const report = reporter.captured[0];
    expect(String(report?.error)).toContain("sheet too big");
    expect(Object.values(report?.context ?? {}).sort()).toEqual(
      [row(1).id, "exports.build", BUSINESS].sort(),
    );
    expect(JSON.stringify(report?.context)).not.toContain(EXPORT_ID);
  });

  it("given a late failure on a row that is no longer waiting, when `queue_failed` answers null, then nothing is reported", async () => {
    const { worker, reporter, marks } = setup(
      [row(1, 5)],
      {
        "exports.build": async () => {
          throw new Error("sheet too big");
        },
      },
      { failedAnswer: null },
    );

    await worker.runDue();

    expect(marks("queue_failed")).toHaveLength(1);
    expect(reporter.captured).toHaveLength(0);
  });

  it("given a handler that throws before the 5th try, when the worker runs, then it is logged as a warning and nothing is reported", async () => {
    const { worker, reporter, lines } = setup([row(1, 2)], {
      "exports.build": async () => {
        throw new Error("mail down");
      },
    });

    await worker.runDue();

    expect(lines.map((line) => `${line.severity} ${line.message}`)).toEqual([
      "WARNING queue item failed",
    ]);
    expect(reporter.captured).toHaveLength(0);
  });

  it("given a claimed row answered as `parked` (its lease ran out after 5 tries), when the worker runs, then no handler runs, nothing is marked and it is reported once with id, kind and business id", async () => {
    const handler = vi.fn(async () => undefined);
    const { worker, reporter, marks, lines } = setup([row(1, 5, "exports.build", "parked")], {
      "exports.build": handler,
    });

    await worker.runDue();

    expect(handler).not.toHaveBeenCalled();
    expect(marks("queue_done")).toHaveLength(0);
    expect(marks("queue_failed")).toHaveLength(0);
    expect(reporter.captured).toHaveLength(1);
    expect(reporter.captured[0]?.context).toEqual({
      queueItemId: row(1).id,
      kind: "exports.build",
      businessId: BUSINESS,
    });
    expect(lines.map((line) => line.severity)).toEqual(["ERROR"]);
  });

  it("given marking a row fails, when the worker runs, then it does not throw and the error is reported with the item's id and kind", async () => {
    const { worker, reporter } = setup(
      [row(1), row(2)],
      { "exports.build": async () => undefined },
      { markError: new Error("db gone") },
    );

    await expect(worker.runDue()).resolves.toBeUndefined();

    expect(reporter.captured.map((report) => report.context)).toEqual([
      { step: "queue mark", queueItemId: row(1).id, kind: "exports.build" },
      { step: "queue mark", queueItemId: row(2).id, kind: "exports.build" },
    ]);
    expect(String(reporter.captured[0]?.error)).toContain("db gone");
  });

  it("given a claimed row that does not parse, when the worker runs, then the error is reported with the id and kind it has", async () => {
    const { worker, reporter } = setup([{ ...row(1), tries: "one" } as unknown as Row], {
      "exports.build": async () => undefined,
    });

    await worker.runDue();

    expect(reporter.captured.map((report) => report.context)).toEqual([
      { step: "queue mark", queueItemId: row(1).id, kind: "exports.build" },
    ]);
  });

  it("given a handler error message with a phone number, when the row is marked failed, then the saved error has the number scrubbed", async () => {
    const { worker, marks } = setup([row(1)], {
      "exports.build": async () => {
        throw new Error("customer +1 (512) 555-8172 has no email");
      },
    });

    await worker.runDue();

    const saved = String(marks("queue_failed")[0]?.params[1]);
    expect(saved).toContain("[phone]");
    expect(saved).not.toContain("555");
  });

  it("Given a handler that throws a `ZodError` with a name as a key, when the row is marked failed, then the saved error has only the safe text", async () => {
    const { worker, marks } = setup([row(1)], {
      "exports.build": async () => {
        z.record(z.string(), z.number()).parse({ "Maria Lopez": "x" });
      },
    });

    await worker.runDue();

    expect(marks("queue_failed")[0]?.params[1]).toBe("Error: unreadable data at * (invalid_type)");
  });

  it("given the claim fails, when the worker runs, then it does not throw and the error is reported", async () => {
    const db = createFakeDb(() => {
      throw new Error("db down");
    });
    const reporter = createFakeErrorReporter();
    const worker = createQueueWorker({
      db,
      handlers: [],
      logger: createLogger("fatal"),
      errorReporter: reporter,
    });

    await expect(worker.runDue()).resolves.toBeUndefined();

    expect(reporter.captured).toHaveLength(1);
    expect(String(reporter.captured[0]?.error)).toContain("db down");
  });
});

describe("queue worker timer", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("given a run is still going, when the timer ticks again, then no second run starts; after stop no run starts", async () => {
    vi.useFakeTimers();
    const db = createFakeDb(() => []);
    // Counts started runs and holds each claim open until `finish` runs.
    let started = 0;
    let finish: () => void = () => undefined;
    const slowDb = {
      ...db,
      asSystem: <T>(work: Parameters<typeof db.asSystem<T>>[0]) => {
        started++;
        return new Promise<T>((resolve, reject) => {
          finish = () => void db.asSystem(work).then(resolve, reject);
        });
      },
    };
    const worker = createQueueWorker({
      db: slowDb,
      handlers: [],
      logger: createLogger("fatal"),
      errorReporter: createFakeErrorReporter(),
    });
    const setIntervalSpy = vi.spyOn(globalThis, "setInterval");

    const stop = worker.start(1000);
    await vi.advanceTimersByTimeAsync(3000);
    expect(started).toBe(1);
    finish();
    await vi.advanceTimersByTimeAsync(0);
    stop();
    await vi.advanceTimersByTimeAsync(5000);

    expect(started).toBe(1);
    // unref: the timer alone does not keep the process alive.
    const timer = setIntervalSpy.mock.results[0]?.value as { hasRef?: () => boolean };
    expect(timer.hasRef?.()).toBe(false);
  });
});

const BAD_VALUE = "jane@example.com";

describe("queue payload schema at enqueue", () => {
  it("given a kind name with capitals or spaces, when `defineQueueKind` runs, then it throws", () => {
    const schema = z.object({});

    expect(() => defineQueueKind("Exports.Build", { schema })).toThrow();
    expect(() => defineQueueKind("exports build", { schema })).toThrow();
  });

  it("given a kind name already defined, when `defineQueueKind` runs again with it, then it throws", () => {
    const again = () => defineQueueKind("exports.build", { schema: z.object({}) });

    expect(again).toThrow("already defined");
  });

  it("given a payload that does not match the kind's schema, when `enqueue` runs, then it throws `QueuePayloadInvalid` naming the kind and no query runs", async () => {
    const db = createFakeDb(() => []);

    const call = db.asCaller(OWNER, (query) =>
      enqueue(query, exportsBuild, { businessId: BUSINESS, payload: { exportId: BAD_VALUE } }),
    );

    await expect(call).rejects.toBeInstanceOf(QueuePayloadInvalid);
    await expect(call).rejects.toThrow("exports.build");
    expect(db.calls).toHaveLength(0);
  });

  it("given a `QueuePayloadInvalid` error, when its message is read, then it holds the bad paths and no payload value", async () => {
    const db = createFakeDb(() => []);

    const error = await db
      .asCaller(OWNER, (query) =>
        enqueue(query, exportsBuild, { businessId: BUSINESS, payload: { exportId: BAD_VALUE } }),
      )
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(QueuePayloadInvalid);
    expect((error as Error).message).toContain("exportId");
    expect((error as Error).message).not.toContain(BAD_VALUE);
  });

  it("given a payload with a bad value under a record key, when `enqueue` runs, then the `QueuePayloadInvalid` message shows the key as `*` and never the key itself", async () => {
    const countsKind = defineQueueKind("tests.counts", {
      schema: z.object({ counts: z.record(z.string().uuid(), z.number()) }),
    });
    const db = createFakeDb(() => []);

    const error = await db
      .asCaller(OWNER, (query) =>
        enqueue(query, countsKind, {
          businessId: BUSINESS,
          payload: { counts: { [BAD_VALUE]: 1 } },
        }),
      )
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(QueuePayloadInvalid);
    expect((error as Error).message).toContain("counts.*");
    expect((error as Error).message).not.toContain(BAD_VALUE);
  });

  it("given a payload that matches, when `enqueue` runs, then `platform.enqueue` gets the business, the kind name, the parsed payload (unknown keys dropped) and the run at, and no action", async () => {
    const db = createFakeDb(() => []);
    const runAt = "2026-12-15T12:00:00.000Z";

    await db.asCaller(OWNER, (query) =>
      enqueue(query, exportsBuild, {
        businessId: BUSINESS,
        payload: { exportId: EXPORT_ID, extra: "dropped" } as { exportId: string },
        runAt,
      }),
    );

    expect(db.calls).toHaveLength(1);
    const [call] = db.calls;
    expect(call?.text).toContain("platform.enqueue");
    expect(call?.params).toHaveLength(4);
    expect(call?.params[0]).toBe(BUSINESS);
    expect(call?.params[1]).toBe("exports.build");
    expect(JSON.parse(String(call?.params[2]))).toEqual({ exportId: EXPORT_ID });
    expect(call?.params[3]).toBe(runAt);
    expect(call?.params).not.toContain("export.run");
  });
});

describe("queue payload schema in the worker", () => {
  it("given a claimed row whose payload matches its kind, when the worker runs, then the handler gets the parsed payload", async () => {
    const seen: unknown[] = [];
    const claimed = { ...row(1), payload: { exportId: EXPORT_ID, extra: "dropped" } };
    const { worker } = setup([claimed], {
      "exports.build": async (item) => {
        seen.push(item.payload);
      },
    });

    await worker.runDue();

    expect(seen).toEqual([{ exportId: EXPORT_ID }]);
  });

  it("given a claimed row whose payload does not match its kind, when the worker runs, then no handler runs and the row is marked failed with `QueuePayloadInvalid` and no payload value", async () => {
    const handler = vi.fn(async () => undefined);
    const claimed = { ...row(1), payload: { exportId: BAD_VALUE } };
    const { worker, marks } = setup([claimed], { "exports.build": handler });

    await worker.runDue();

    expect(handler).not.toHaveBeenCalled();
    const failed = marks("queue_failed");
    expect(failed.map((call) => call.params[0])).toEqual([row(1).id]);
    expect(String(failed[0]?.params[1])).toContain("QueuePayloadInvalid");
    expect(String(failed[0]?.params[1])).not.toContain(BAD_VALUE);
    expect(marks("queue_done")).toHaveLength(0);
  });

  it("given two handlers for one kind, when the worker is built, then it throws", () => {
    const run = async () => undefined;

    const build = () =>
      createQueueWorker({
        db: createFakeDb(() => []),
        handlers: [queueHandler(exportsBuild, run), queueHandler(exportsBuild, run)],
        logger: createLogger("fatal"),
        errorReporter: createFakeErrorReporter(),
      });

    expect(build).toThrow();
  });
});

describe("queue handler time limit", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  /** A handler that never ends by itself; `finish` ends it. Keeps the `signal` it got. */
  const stuck = () => {
    const signals: AbortSignal[] = [];
    let finish: () => void = () => undefined;
    const run: Run = (_item, { signal }) => {
      signals.push(signal);
      return new Promise<void>((resolve) => {
        finish = resolve;
      });
    };
    return { run, signals, finish: () => finish() };
  };

  it("given a handler that runs past the time limit, when the worker runs, then the row is marked failed with `QueueTimeout` and the next item still runs", async () => {
    const seen: string[] = [];
    const { run } = stuck();
    const { worker, marks } = setup(
      [row(1), row(2)],
      {
        "exports.build": async (item, context) => {
          seen.push(item.id);
          if (item.id === row(1).id) await run(item, context);
        },
      },
      { handlerLimitMs: 1000 },
    );

    const running = worker.runDue();
    await vi.advanceTimersByTimeAsync(1000);
    await running;

    const failed = marks("queue_failed");
    expect(failed.map((call) => call.params[0])).toEqual([row(1).id]);
    expect(String(failed[0]?.params[1])).toContain("QueueTimeout");
    expect(seen).toEqual([row(1).id, row(2).id]);
    expect(marks("queue_done").map((call) => call.params[0])).toEqual([row(2).id]);
  });

  it("given a handler that runs past the time limit, when the limit passes, then the `signal` it got is aborted", async () => {
    const { run, signals } = stuck();
    const { worker } = setup([row(1)], { "exports.build": run }, { handlerLimitMs: 1000 });

    const running = worker.runDue();
    await vi.advanceTimersByTimeAsync(999);
    expect(signals[0]?.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await running;

    expect(signals[0]?.aborted).toBe(true);
  });

  it("given a handler that times out and finishes later, when it finishes, then the row is not marked again", async () => {
    const { run, finish } = stuck();
    const { worker, marks } = setup([row(1)], { "exports.build": run }, { handlerLimitMs: 1000 });
    const running = worker.runDue();
    await vi.advanceTimersByTimeAsync(1000);
    await running;

    finish();
    await vi.advanceTimersByTimeAsync(0);

    expect(marks("queue_failed")).toHaveLength(1);
    expect(marks("queue_done")).toHaveLength(0);
  });

  it("given a handler that throws before it returns a promise, when the worker runs, then the row is marked failed with its error and no timer is left", async () => {
    const run: Run = () => {
      throw new Error("bad start");
    };
    const { worker, marks } = setup([row(1)], { "exports.build": run }, { handlerLimitMs: 1000 });

    await worker.runDue();

    const failed = marks("queue_failed");
    expect(failed.map((call) => call.params[0])).toEqual([row(1).id]);
    expect(String(failed[0]?.params[1])).toContain("bad start");
    expect(vi.getTimerCount()).toBe(0);
  });

  it("given a handler that finishes in time, when the worker runs, then the row is marked done and no timer is left", async () => {
    const { worker, marks } = setup(
      [row(1)],
      { "exports.build": async () => undefined },
      { handlerLimitMs: 1000 },
    );

    await worker.runDue();

    expect(marks("queue_done").map((call) => call.params[0])).toEqual([row(1).id]);
    expect(marks("queue_failed")).toHaveLength(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("given no `handlerLimitMs`, when the worker is built, then the limit is `QUEUE_HANDLER_LIMIT_MS`, 5 minutes, half the 10 minute lease", async () => {
    const { run } = stuck();
    const { worker, marks } = setup([row(1)], { "exports.build": run });

    const running = worker.runDue();
    await vi.advanceTimersByTimeAsync(QUEUE_HANDLER_LIMIT_MS - 1);
    expect(marks("queue_failed")).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1);
    await running;

    expect(QUEUE_HANDLER_LIMIT_MS).toBe(5 * 60 * 1000);
    expect(marks("queue_failed")).toHaveLength(1);
  });
});

describe("queue handler outside a transaction", () => {
  it("given a handler, when the worker runs it, then `insideTransaction()` is false inside it", async () => {
    const seen: boolean[] = [];
    const { worker } = setup([row(1)], {
      "exports.build": async () => {
        seen.push(insideTransaction());
      },
    });

    await worker.runDue();

    expect(seen).toEqual([false]);
  });

  it("given a handler that calls an `outsideTransaction`-wrapped port, when the worker runs, then the call is not refused and the row is marked done", async () => {
    const sent: string[] = [];
    const mail = outsideTransaction("mail", {
      send: async (to: string) => {
        sent.push(to);
      },
    });
    const { worker, marks } = setup([row(1)], {
      "exports.build": async () => {
        await mail.send("owner");
      },
    });

    await worker.runDue();

    expect(sent).toEqual(["owner"]);
    expect(marks("queue_done").map((call) => call.params[0])).toEqual([row(1).id]);
    expect(marks("queue_failed")).toHaveLength(0);
  });
});
