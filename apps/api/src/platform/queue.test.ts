// Spec: agent-os/specs/2026-12-15-1030-job-queue (acceptance "Worker")
import { afterEach, describe, expect, it, vi } from "vitest";
import { createFakeDb } from "./db";
import { createLogger } from "./logger";
import { createFakeErrorReporter } from "./monitoring";
import { createQueueWorker, type QueueItem } from "./queue";

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const EXPORT_ID = "0193b6a0-7c00-7000-8000-0000000000e1";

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
type Handlers = Record<string, (item: QueueItem) => Promise<void>>;

/**
 * A database that hands out the given rows as they are claimed and keeps what the worker marks. queue_failed
 * answers 'parked' at 5 tries, like the SQL, unless `failedAnswer` says otherwise. With
 * `markError`, queue_done throws it. Log lines are kept in `lines`.
 */
function setup(
  rows: Row[],
  handlers: Handlers,
  options: { failedAnswer?: string | null; markError?: Error } = {},
) {
  const { failedAnswer, markError } = options;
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
    handlers,
    logger: createLogger("debug", {}, (line) => lines.push(JSON.parse(line))),
    errorReporter: reporter,
  });
  const marks = (word: string) => db.calls.filter((call) => call.text.includes(word));
  return { worker, db, reporter, marks, lines };
}

describe("queue worker", () => {
  it("given a due item with a handler for its kind, when the worker runs, then the handler gets the item and the row is marked done", async () => {
    const seen: QueueItem[] = [];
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

  it("given the claim fails, when the worker runs, then it does not throw and the error is reported", async () => {
    const db = createFakeDb(() => {
      throw new Error("db down");
    });
    const reporter = createFakeErrorReporter();
    const worker = createQueueWorker({
      db,
      handlers: {},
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
      handlers: {},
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
